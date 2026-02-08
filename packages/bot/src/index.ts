/**
 * Ticky Bot - Main Entry Point
 * AI-powered bot that creates Jira tickets from Slack conversations and GitHub context
 */

import { initializeDevtools } from "@bot/ai/devtools";
import { configureAiSdk } from "@bot/ai-sdk-config.mutable";
import { setupHandlers } from "@bot/bot/handlers";
import { startBot } from "@bot/bot/startup";
import {
  type BotContext,
  createBot,
  initializeOrganizations,
} from "@bot/bot/state";
import { loadConfig } from "@bot/config";
import { createDatabaseContext } from "@bot/db";
import { getErrorMessage } from "@bot/utils/errors";

// 1. Initialize logic (runs once when the server starts)
export const initBot = async (): Promise<BotContext> => {
  configureAiSdk();
  initializeDevtools();

  const config = loadConfig();
  const db = createDatabaseContext();
  const initialBot = createBot(config, db);
  const bot = await initializeOrganizations(initialBot);

  setupHandlers(bot);

  const startResult = await startBot(bot);

  if (startResult.isErr()) {
    console.error(
      "❌ Failed to start bot:",
      getErrorMessage(startResult.error)
    );
    // In a plugin, we don't necessarily want to kill the whole web server,
    // but if the bot is critical, you can throw an error here.
    throw new Error(getErrorMessage(startResult.error));
  }

  console.log("🤖 Ticky Bot is running inside TanStack Start (Bun)");

  return bot;
};
