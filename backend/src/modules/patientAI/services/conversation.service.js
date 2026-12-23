import mongoose from "mongoose";

import PatientAIConversation from "../models/PatientAIConversation.js";
import { AI_CONFIG } from "../config/ai.config.js";

const isValidPatientId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const isValidConversationId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const validatePatientId = (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
};

const validateConversationId = (conversationId) => {
  if (!isValidConversationId(conversationId)) {
    const error = new Error("Invalid conversation identifier.");
    error.statusCode = 400;
    throw error;
  }
};

const MAX_MESSAGES_PER_CONVERSATION = 100;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_RETENTION_DAYS = 30;

/**
 * Normalize the configured retention window. Invalid or missing values fall
 * back to the safe 30-day default so cleanup never deletes everything.
 */
export const resolveRetentionDays = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_RETENTION_DAYS;
};

/**
 * Patient AI conversation persistence.
 *
 * Every conversation is owned exclusively by the authenticated patient.
 * Ownership is validated on every read and delete. No patient medical
 * records are stored inside conversation documents — only the patient's
 * own messages and the assistant's replies.
 */

export const listPatientConversations = async ({ patientId, page, limit }) => {
  validatePatientId(patientId);

  const pageValue = Math.max(1, Number(page) || 1);
  const limitValue = Math.min(Math.max(1, Number(limit) || 20), 50);
  const skip = (pageValue - 1) * limitValue;

  const [conversations, total] = await Promise.all([
    PatientAIConversation.find({ patientId })
      .select("title lastMessageAt messageCount createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitValue)
      .lean(),
    PatientAIConversation.countDocuments({ patientId }),
  ]);

  return {
    conversations: conversations.map((c) => ({
      id: String(c._id),
      title: c.title,
      messageCount: c.messageCount,
      lastMessageAt: c.lastMessageAt ? new Date(c.lastMessageAt).toISOString() : null,
      createdAt: new Date(c.createdAt).toISOString(),
      updatedAt: new Date(c.updatedAt).toISOString(),
    })),
    pagination: {
      page: pageValue,
      limit: limitValue,
      total,
      totalPages: Math.ceil(total / limitValue),
    },
  };
};

export const getPatientConversation = async ({ patientId, conversationId }) => {
  validatePatientId(patientId);
  validateConversationId(conversationId);

  const conversation = await PatientAIConversation.findOne({
    _id: conversationId,
    patientId,
  })
    .select("title messages lastMessageAt messageCount createdAt updatedAt")
    .lean();

  if (!conversation) {
    const error = new Error("Conversation not found.");
    error.statusCode = 404;
    throw error;
  }

  return {
    id: String(conversation._id),
    title: conversation.title,
    messages: (conversation.messages || []).map((m) => ({
      id: String(m._id),
      role: m.role,
      content: m.content,
      createdAt: new Date(m.createdAt).toISOString(),
    })),
    lastMessageAt: conversation.lastMessageAt
      ? new Date(conversation.lastMessageAt).toISOString()
      : null,
    messageCount: conversation.messageCount,
    createdAt: new Date(conversation.createdAt).toISOString(),
    updatedAt: new Date(conversation.updatedAt).toISOString(),
  };
};

export const createPatientConversation = async ({ patientId, title }) => {
  validatePatientId(patientId);

  const existingCount = await PatientAIConversation.countDocuments({ patientId });
  if (existingCount >= AI_CONFIG.maxConversationsPerPatient) {
    const error = new Error(
      "Conversation limit reached. Delete an existing conversation before creating a new one."
    );
    error.statusCode = 409;
    throw error;
  }

  const conversation = await PatientAIConversation.create({
    patientId,
    title: title || "New conversation",
    messages: [],
    lastMessageAt: new Date(),
    messageCount: 0,
  });

  return {
    id: String(conversation._id),
    title: conversation.title,
    messages: [],
    lastMessageAt: new Date(conversation.lastMessageAt).toISOString(),
    messageCount: 0,
    createdAt: new Date(conversation.createdAt).toISOString(),
    updatedAt: new Date(conversation.updatedAt).toISOString(),
  };
};

export const appendMessagesToConversation = async ({
  patientId,
  conversationId,
  userMessage,
  assistantReply,
}) => {
  validatePatientId(patientId);
  validateConversationId(conversationId);

  const now = new Date();
  const userMessageDoc = {
    _id: new mongoose.Types.ObjectId(),
    role: "user",
    content: userMessage,
    createdAt: now,
  };
  const assistantMessageDoc = {
    _id: new mongoose.Types.ObjectId(),
    role: "assistant",
    content: assistantReply,
    createdAt: new Date(now.getTime() + 1),
  };

  const conversation = await PatientAIConversation.findOneAndUpdate(
    { _id: conversationId, patientId },
    {
      $push: {
        messages: { $each: [userMessageDoc, assistantMessageDoc] },
      },
      $set: {
        lastMessageAt: assistantMessageDoc.createdAt,
        updatedAt: now,
      },
      $inc: { messageCount: 2 },
    },
    { new: true }
  )
    .select("title messages lastMessageAt messageCount updatedAt")
    .lean();

  if (!conversation) {
    const error = new Error("Conversation not found.");
    error.statusCode = 404;
    throw error;
  }

  // Cap message count to prevent unbounded growth: keep the most recent N.
  if ((conversation.messages || []).length > MAX_MESSAGES_PER_CONVERSATION) {
    await PatientAIConversation.findOneAndUpdate(
      { _id: conversationId, patientId },
      {
        $set: {
          messages: (conversation.messages || [])
            .slice(-MAX_MESSAGES_PER_CONVERSATION),
        },
      }
    );
  }

  return {
    id: String(conversation._id),
    title: conversation.title,
    messages: (conversation.messages || [])
      .slice(-MAX_MESSAGES_PER_CONVERSATION)
      .map((m) => ({
        id: String(m._id),
        role: m.role,
        content: m.content,
        createdAt: new Date(m.createdAt).toISOString(),
      })),
    lastMessageAt: new Date(conversation.lastMessageAt).toISOString(),
    messageCount: conversation.messageCount,
    updatedAt: new Date(conversation.updatedAt).toISOString(),
  };
};

export const deletePatientConversation = async ({ patientId, conversationId }) => {
  validatePatientId(patientId);
  validateConversationId(conversationId);

  const result = await PatientAIConversation.deleteOne({
    _id: conversationId,
    patientId,
  });

  if (result.deletedCount === 0) {
    const error = new Error("Conversation not found.");
    error.statusCode = 404;
    throw error;
  }

  return { id: conversationId };
};

/**
 * Delete conversations whose last activity (`updatedAt`) is older than the
 * retention window. Conversations updated exactly at the cutoff, and all
 * more recent conversations, are preserved.
 *
 * The model and clock are injectable so retention behavior can be tested
 * without a live MongoDB connection.
 */
export const cleanupOldConversations = async ({
  retentionDays,
  now,
  model,
} = {}) => {
  const days = resolveRetentionDays(
    retentionDays === undefined ? AI_CONFIG.retentionDays : retentionDays
  );
  const referenceTime =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const cutoff = new Date(referenceTime.getTime() - days * MILLISECONDS_PER_DAY);

  const conversationModel = model || PatientAIConversation;
  const result = await conversationModel.deleteMany({
    updatedAt: { $lt: cutoff },
  });

  return {
    deletedCount: Number(result?.deletedCount) || 0,
    cutoff,
    retentionDays: days,
  };
};
