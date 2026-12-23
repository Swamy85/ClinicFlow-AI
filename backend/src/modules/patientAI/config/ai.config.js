import { createHash } from "node:crypto";

/**
 * Patient AI Assistant configuration.
 *
 * All configuration is server-side and read from environment variables.
 * No provider credentials are ever returned to the frontend.
 */

const requiredBoolean = (value) =>
  value === "1" || value === "true" || value === "yes";

const parsePositiveInt = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const redactApiKey = (key) => {
  if (!key || typeof key !== "string") return null;
  if (key.length <= 8) return "****";
  return `${key.slice(0, 4)}...${"*".repeat(key.length - 8)}${key.slice(-4)}`;
};

export const AI_CONFIG = Object.freeze({
  enabled: requiredBoolean(process.env.AI_ENABLED),

  provider: (process.env.AI_PROVIDER || "ollama").toLowerCase(),

  model: process.env.AI_MODEL || "qwen2.5:3b",

  baseUrl: process.env.AI_BASE_URL || "http://localhost:11434",

  apiKey: process.env.AI_API_KEY || undefined,

  requestTimeoutMs: parsePositiveInt(
    process.env.AI_REQUEST_TIMEOUT_MS,
    30_000
  ),

  maxOutputTokens: parsePositiveInt(
    process.env.AI_MAX_OUTPUT_TOKENS,
    512
  ),

  temperature: parsePositiveInt(
    process.env.AI_TEMPERATURE,
    2
  ) / 10,

  // Conversation retention window in days. Conversations older than this are
  // eligible for cleanup. Default: 30 days.
  retentionDays: parsePositiveInt(
    process.env.AI_CONVERSATION_RETENTION_DAYS,
    30
  ),

  // Per-patient conversation cap to prevent unbounded growth.
  maxConversationsPerPatient: parsePositiveInt(
    process.env.AI_MAX_CONVERSATIONS_PER_PATIENT,
    50
  ),

  // Message size limits.
  maxUserMessageChars: parsePositiveInt(
    process.env.AI_MAX_USER_MESSAGE_CHARS,
    2000
  ),

  maxAssistantResponseChars: parsePositiveInt(
    process.env.AI_MAX_ASSISTANT_RESPONSE_CHARS,
    2000
  ),

  // Hashes an API key for safe logging/diagnostics.
  hashApiKey: (key) => (key ? createHash("sha256").update(key).digest("hex").slice(0, 16) : null),

  // Safe description of the configured provider for status responses.
  providerSummary: () => ({
    provider: AI_CONFIG.provider,
    model: AI_CONFIG.model,
    baseUrl: AI_CONFIG.baseUrl,
    apiKeyConfigured: Boolean(AI_CONFIG.apiKey),
    enabled: AI_CONFIG.enabled,
  }),
});
