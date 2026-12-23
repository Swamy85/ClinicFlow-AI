import { OllamaProvider } from "./ollama.provider.js";
import { AI_CONFIG } from "../config/ai.config.js";

/**
 * Provider factory for the Patient AI Assistant.
 *
 * Only Ollama is supported by default. Additional providers can be added here
 * without changing the controller or service layer.
 */

const PROVIDER_REGISTRY = {
  ollama: OllamaProvider,
};

/**
 * Resolve and instantiate the configured AI provider.
 * Throws a descriptive error when the configured provider is unknown.
 * @returns {import("./base.provider.js").AIProvider}
 */
export const resolveProvider = () => {
  const { provider, enabled } = AI_CONFIG;

  if (!enabled) {
    const error = new Error("Patient AI Assistant is disabled.");
    error.name = "AIDisabledError";
    error.statusCode = 503;
    throw error;
  }

  const ProviderClass = PROVIDER_REGISTRY[provider];
  if (!ProviderClass) {
    const error = new Error(
      `Unsupported AI provider "${provider}". Configured providers: ${Object.keys(PROVIDER_REGISTRY).join(", ")}.`
    );
    error.name = "UnsupportedProviderError";
    error.statusCode = 500;
    throw error;
  }

  return new ProviderClass();
};

export const supportedProviders = () => Object.keys(PROVIDER_REGISTRY);
