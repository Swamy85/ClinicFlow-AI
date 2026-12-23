import { z } from "zod";

export const ChatMessageSchema = z.object({
  message: z
    .string()
    .min(1, "Message is required.")
    .max(2000, "Message is too long. Maximum 2,000 characters."),
  conversationId: z
    .string()
    .min(1, "Conversation ID is required.")
    .max(128, "Conversation ID is too long.")
    .optional(),
});

export const ConversationIdParamsSchema = z.object({
  conversationId: z
    .string()
    .min(1, "Conversation ID is required.")
    .max(128, "Conversation ID is too long."),
});

export const ConversationQuerySchema = z.object({
  page: z
    .string()
    .regex(/^\d+$/, "Page must be a positive integer.")
    .transform((value) => Number(value))
    .default("1"),
  limit: z
    .string()
    .regex(/^\d+$/, "Limit must be a positive integer.")
    .transform((value) => Number(value))
    .default("20"),
});

export const ChatResponseSchema = z.object({
  reply: z.string().min(1, "Assistant reply is required."),
  sources: z.array(z.string()).optional(),
  grounded: z.boolean().default(false),
});
