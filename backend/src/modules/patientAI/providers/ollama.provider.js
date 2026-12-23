import { AI_CONFIG } from "../config/ai.config.js";
import {
  ProviderError,
  ProviderUnavailableError,
  ProviderTimeoutError,
  ProviderInvalidResponseError,
} from "./base.provider.js";

const OLLAMA_CHAT_PATH = "/api/chat";
const OLLAMA_TAGS_PATH = "/api/tags";

/**
 * Ollama provider adapter for the Patient AI Assistant.
 *
 * All configuration comes from AI_CONFIG (environment variables). No model
 * downloads are performed automatically. Provider errors are normalized into
 * typed ProviderError subclasses so the controller can handle them safely.
 */
export class OllamaProvider {
  constructor({ name = "ollama" } = {}) {
    this.name = name;
    this._baseUrl = AI_CONFIG.baseUrl.replace(/\/+$/, "");
    this._model = AI_CONFIG.model;
    this._timeoutMs = AI_CONFIG.requestTimeoutMs;
  }

  _abortSignal(timeoutMs = this._timeoutMs) {
    return AbortSignal.timeout(timeoutMs);
  }

  async isAvailable() {
    try {
      const response = await fetch(`${this._baseUrl}${OLLAMA_TAGS_PATH}`, {
        method: "GET",
        signal: this._abortSignal(8_000),
      });
      if (!response.ok) return false;
      const body = await response.json();
      return Array.isArray(body.models);
    } catch {
      return false;
    }
  }

  async generate(messages, options = {}) {
    const model = options.model || this._model;
    const timeoutMs = options.timeoutMs || this._timeoutMs;
    const temperature =
      options.temperature !== undefined
        ? Number(options.temperature)
        : AI_CONFIG.temperature;

    const payload = {
      model,
      messages: messages.map(({ role, content }) => ({ role, content })),
      stream: false,
      options: {
        temperature,
        num_predict: options.maxTokens || AI_CONFIG.maxOutputTokens,
      },
    };

    let response;
    try {
      response = await fetch(`${this._baseUrl}${OLLAMA_CHAT_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: this._abortSignal(timeoutMs),
      });
    } catch (error) {
      if (error.name === "TimeoutError" || error.code === "ETIMEDOUT") {
        throw new ProviderTimeoutError(
          `Ollama request timed out after ${timeoutMs}ms.`,
          { provider: this.name, retryable: true }
        );
      }
      throw new ProviderUnavailableError(
        `Ollama is unavailable: ${error.message}`,
        { provider: this.name, retryable: true }
      );
    }

    if (!response.ok) {
      const providerMessage = await response
        .text()
        .then((text) => text.slice(0, 500))
        .catch(() => "");
      throw new ProviderUnavailableError(
        `Ollama returned status ${response.status}: ${providerMessage}`,
        {
          provider: this.name,
          retryable: response.status >= 500,
          providerStatus: response.status,
          providerMessage,
        }
      );
    }

    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw new ProviderInvalidResponseError(
        "Ollama returned an unparseable response.",
        { provider: this.name, retryable: false }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      !body.message ||
      typeof body.message.content !== "string"
    ) {
      throw new ProviderInvalidResponseError(
        "Ollama response is missing message content.",
        { provider: this.name, retryable: false }
      );
    }

    return body.message.content;
  }
}

export const createOllamaProvider = (dependencies) => new OllamaProvider(dependencies);
