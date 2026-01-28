/**
 * AI Client (OpenRouter with Vercel AI SDK)
 * Handles AI client creation and re-exports AI functionality
 */

import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { wrapModelWithDevtools } from "./devtools";

/**
 * Create an AI client instance
 * Automatically wraps with DevTools middleware if NODE_ENV=development
 */
export function createAIClient(apiKey: string, model = "openai/gpt-5.1") {
  const openrouter = createOpenRouter({
    apiKey,
  });
  const baseModel = openrouter(model);

  // Wrap with DevTools middleware if enabled
  return wrapModelWithDevtools(baseModel);
}
