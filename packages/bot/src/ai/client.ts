/**
 * AI Client (OpenRouter/OpenAI with Vercel AI SDK)
 * Handles AI client creation and re-exports AI functionality
 */

import { createOpenAI } from "@ai-sdk/openai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import { wrapModelWithDevtools } from "./devtools";

export type AIProvider = "openrouter" | "openai";

const DEFAULT_MODELS: Record<AIProvider, string> = {
  openrouter: "openai/gpt-5.2",
  openai: "gpt-5.2",
};

/**
 * Create an AI client instance for the specified provider
 * Automatically wraps with DevTools middleware if NODE_ENV=development
 * Returns null if API key is not configured
 */
export function createAIClient(
  provider: AIProvider,
  apiKey: string | undefined,
  model?: string
): LanguageModel | null {
  if (!apiKey) {
    console.warn(
      `⚠️  AI client not configured: ${provider.toUpperCase()} API key not set`
    );
    // Return a dummy model that will fail gracefully
    // This allows the bot to start even without AI configured
    return null;
  }

  const modelId = model ?? DEFAULT_MODELS[provider];

  const baseModel =
    provider === "openai"
      ? createOpenAI({ apiKey })(modelId)
      : createOpenRouter({ apiKey })(modelId);

  // Wrap with DevTools middleware if enabled
  return wrapModelWithDevtools(baseModel);
}
