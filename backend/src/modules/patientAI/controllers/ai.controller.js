import {
  generateAssistantResponse as _generateAssistantResponse,
} from "../services/ai.service.js";
import {
  listPatientConversations as _listPatientConversations,
  getPatientConversation as _getPatientConversation,
  createPatientConversation as _createPatientConversation,
  appendMessagesToConversation as _appendMessagesToConversation,
  deletePatientConversation as _deletePatientConversation,
} from "../services/conversation.service.js";
import { resolveProvider as _defaultResolveProvider } from "../providers/providerFactory.js";
import { AI_CONFIG } from "../config/ai.config.js";
import {
  ChatMessageSchema,
  ConversationIdParamsSchema,
  ConversationQuerySchema,
  ChatResponseSchema,
} from "../validators/ai.validators.js";
let _generate = _generateAssistantResponse;
let _listConversations = _listPatientConversations;
let _getConversation = _getPatientConversation;
let _createConversation = _createPatientConversation;
let _appendMessages = _appendMessagesToConversation;
let _deleteConversation = _deletePatientConversation;
let _resolveProvider = _defaultResolveProvider;

/**
 * For testing only: override service dependencies.
 */
export const setAiServices = ({
  generateAssistantResponse,
  listPatientConversations,
  getPatientConversation,
  createPatientConversation,
  appendMessagesToConversation,
  deletePatientConversation,
  resolveProvider,
} = {}) => {
  if (generateAssistantResponse) _generate = generateAssistantResponse;
  if (listPatientConversations) _listConversations = listPatientConversations;
  if (getPatientConversation) _getConversation = getPatientConversation;
  if (createPatientConversation) _createConversation = createPatientConversation;
  if (appendMessagesToConversation) _appendMessages = appendMessagesToConversation;
  if (deletePatientConversation) _deleteConversation = deletePatientConversation;
  if (resolveProvider) _resolveProvider = resolveProvider;
};

export const clearAiServices = () => {
  _generate = _generateAssistantResponse;
  _listConversations = _listPatientConversations;
  _getConversation = _getPatientConversation;
  _createConversation = _createPatientConversation;
  _appendMessages = _appendMessagesToConversation;
  _deleteConversation = _deletePatientConversation;
  _resolveProvider = _defaultResolveProvider;
};

/**
 * Patient AI Assistant controller.
 *
 * The controller never calls the LLM provider directly. All generation goes
 * through ai.service.js, which uses the provider adapter interface. Patient
 * identity is derived exclusively from req.user (the authenticated session).
 * Client-supplied patient IDs are never trusted.
 */

const errors = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));

export const chatController = async (req, res) => {
  const patientId = req.user.id;

  const parsed = ChatMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Request validation failed.",
      errors: errors(parsed.error),
    });
  }

  const { message } = parsed.data;
  const { conversationId } = parsed.data;

  let recentMessages = [];
  let targetConversationId = conversationId;

  // If a conversation ID is supplied, validate ownership before use.
  if (conversationId) {
    try {
      const existing = await _getConversation({
        patientId,
        conversationId,
      });
      recentMessages = existing.messages;
      targetConversationId = existing.id;
    } catch (error) {
      if (error.statusCode === 404) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }
      throw error;
    }
  }

  let assistantReply;
  let sources = [];
  let grounded = false;

  try {
    const result = await _generate({
      patientId,
      userMessage: message,
      recentMessages,
    });
    assistantReply = result.reply;
    sources = result.sources || [];
    grounded = Boolean(result.grounded);
  } catch (error) {
    if (error.name === "AIDisabledError") {
      return res.status(503).json({
        success: false,
        message: "The patient AI assistant is currently disabled.",
      });
    }
    if (error.name === "UnsupportedProviderError") {
      return res.status(500).json({
        success: false,
        message: "The AI provider is not configured correctly.",
      });
    }
    if (error.name === "ProviderUnavailableError") {
      return res.status(503).json({
        success: false,
        message: "The AI assistant is temporarily unavailable. Please try again later.",
      });
    }
    if (error.name === "ProviderTimeoutError") {
      return res.status(504).json({
        success: false,
        message: "The AI assistant took too long to respond. Please try again.",
      });
    }
    if (error.name === "ProviderInvalidResponseError") {
      return res.status(502).json({
        success: false,
        message: "The AI assistant returned an invalid response. Please try again.",
      });
    }
    throw error;
  }

  // Persist the exchange if conversation persistence is enabled.
  let conversationIdResult = targetConversationId;
  let messageCount = 0;

  if (conversationIdResult) {
    try {
      const updated = await _appendMessages({
        patientId,
        conversationId: conversationIdResult,
        userMessage: message,
        assistantReply,
      });
      messageCount = updated.messageCount;
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("Conversation persistence failed:", error.message);
      }
    }
  } else {
    try {
      const created = await _createConversation({
        patientId,
        title: message.slice(0, 60),
      });
      conversationIdResult = created.id;
      messageCount = created.messageCount;
      await _appendMessages({
        patientId,
        conversationId: conversationIdResult,
        userMessage: message,
        assistantReply,
      });
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("Conversation creation failed:", error.message);
      }
    }
  }

  const response = ChatResponseSchema.parse({
    reply: assistantReply,
    sources,
    grounded,
  });

  return res.status(200).json({
    success: true,
    message: "Assistant response generated successfully.",
    data: {
      ...response,
      conversationId: conversationIdResult || null,
      messageCount,
    },
  });
};

export const listConversationsController = async (req, res) => {
  const patientId = req.user.id;

  const parsed = ConversationQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid query parameters.",
      errors: errors(parsed.error),
    });
  }

  const result = await _listConversations({
    patientId,
    page: parsed.data.page,
    limit: parsed.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Conversations retrieved successfully.",
    data: result,
  });
};

export const getConversationController = async (req, res) => {
  const patientId = req.user.id;

  const parsed = ConversationIdParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid conversation ID.",
      errors: errors(parsed.error),
    });
  }

  const conversation = await _getConversation({
    patientId,
    conversationId: parsed.data.conversationId,
  });

  return res.status(200).json({
    success: true,
    message: "Conversation retrieved successfully.",
    data: conversation,
  });
};

export const deleteConversationController = async (req, res) => {
  const patientId = req.user.id;

  const parsed = ConversationIdParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid conversation ID.",
      errors: errors(parsed.error),
    });
  }

  await _deleteConversation({
    patientId,
    conversationId: parsed.data.conversationId,
  });

  return res.status(200).json({
    success: true,
    message: "Conversation deleted successfully.",
  });
};

export const aiStatusController = async (req, res) => {
  let provider;

  try {
    provider = _resolveProvider();
  } catch (error) {
    // A disabled assistant is a valid, expected state rather than a server
    // failure. Report it explicitly so clients can show an accurate message
    // and avoid sending messages that are known to fail.
    if (error.name === "AIDisabledError") {
      return res.status(200).json({
        success: true,
        message: "AI assistant is disabled.",
        data: {
          enabled: false,
          provider: AI_CONFIG.provider,
          model: "configured",
          available: false,
        },
      });
    }
    throw error;
  }

  let providerAvailable = false;

  try {
    providerAvailable = await provider.isAvailable();
  } catch {
    providerAvailable = false;
  }

  return res.status(200).json({
    success: true,
    message: "AI assistant status retrieved successfully.",
    data: {
      enabled: true,
      provider: provider.name,
      model: "configured",
      available: providerAvailable,
    },
  });
};
