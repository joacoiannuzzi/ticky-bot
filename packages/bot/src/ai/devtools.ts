/**
 * AI SDK Devtools
 * Provides debugging and monitoring for AI SDK calls via middleware
 * @see https://ai-sdk.dev/docs/ai-sdk-core/devtools
 */

import { devToolsMiddleware } from "@ai-sdk/devtools";
import { env } from "@ticky-bot/env/server";
import { type LanguageModel, wrapLanguageModel } from "ai";

/**
 * Check if devtools are enabled by reading from environment
 */
export function isDevtoolsEnabled(): boolean {
  return env.NODE_ENV === "development";
}

/**
 * Initialize AI devtools for debugging
 * Set NODE_ENV=development in .env to enable
 *
 * Run `npx @ai-sdk/devtools` to view the DevTools UI at http://localhost:4983
 */
export function initializeDevtools(): boolean {
  const enabled = isDevtoolsEnabled();

  if (enabled) {
    console.log("🔧 AI SDK Devtools enabled");
    console.log("   Run: bun run ai-devtools");
    console.log("   View: http://localhost:4983");
  }

  return enabled;
}

/**
 * Wrap a language model with DevTools middleware if enabled
 * This captures all AI SDK calls for debugging
 * Accepts both v2 and v3 models - wrapLanguageModel handles conversion internally
 */
export function wrapModelWithDevtools(model: LanguageModel): LanguageModel {
  if (!isDevtoolsEnabled()) {
    return model;
  }

  try {
    const wrappedModel = wrapLanguageModel({
      // @ts-expect-error - Something wrong with the types but it's actually correct
      model,
      middleware: devToolsMiddleware(),
    });
    return wrappedModel;
  } catch (error) {
    console.warn("Failed to wrap model with DevTools:", error);
    return model;
  }
}
