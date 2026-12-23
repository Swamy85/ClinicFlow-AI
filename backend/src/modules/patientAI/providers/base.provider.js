/**
 * Patient AI provider interface.
 *
 * Every provider adapter must implement `generate` and return a normalized
 * response. The controller never calls a provider SDK directly; it always
 * goes through this interface.
 */

export class ProviderError extends Error {
  constructor(message, { statusCode = 502, provider, retryable = false } = {}) {
    super(message);
    this.name = "ProviderError";
    this.statusCode = statusCode;
    this.provider = provider || null;
    this.retryable = Boolean(retryable);
  }
}

export class ProviderUnavailableError extends ProviderError {
  constructor(message, { provider, retryable = true } = {}) {
    super(message, { statusCode: 503, provider, retryable });
    this.name = "ProviderUnavailableError";
  }
}

export class ProviderTimeoutError extends ProviderError {
  constructor(message, { provider, retryable = true } = {}) {
    super(message, { statusCode: 504, provider, retryable });
    this.name = "ProviderTimeoutError";
  }
}

export class ProviderInvalidResponseError extends ProviderError {
  constructor(message, { provider, retryable = false } = {}) {
    super(message, { statusCode: 502, provider, retryable });
    this.name = "ProviderInvalidResponseError";
  }
}

export class AIProvider {
  constructor({ name } = {}) {
    this.name = name || "ai-provider";
  }

  /**
   * Generate a completion from a list of messages.
   * @param {Array<{role: string, content: string}>} messages
   * @param {object} options
   * @returns {Promise<string>}
   */
  async generate(messages, options = {}) {
    throw new ProviderError("generate() is not implemented.", {
      statusCode: 501,
      provider: this.name,
    });
  }

  /**
   * Check whether the provider is reachable and configured.
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    return false;
  }
}
