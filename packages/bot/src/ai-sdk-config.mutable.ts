/**
 * AI SDK Global Configuration
 * This file contains mutable global configuration for the Vercel AI SDK.
 */

export const configureAiSdk = (): void => {
  // Disable AI SDK warnings in production
  globalThis.AI_SDK_LOG_WARNINGS = false;
};
