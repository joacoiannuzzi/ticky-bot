/**
 * Ticky Bot - Main Entry Point
 * AI-powered bot that creates Jira tickets from Slack conversations and GitHub context
 */

import { initializeDevtools } from "@bot/ai/devtools";
import { configureAiSdk } from "@bot/ai-sdk-config.mutable";
import { setupHandlers } from "@bot/bot/handlers";
import { startBot } from "@bot/bot/startup";

export type { BotContext, BotStatus } from "@bot/bot/state";

import type { BotContext } from "@bot/bot/state";
import { createBot, initializeOrganizations } from "@bot/bot/state";

import { loadConfig } from "@bot/config";
import { createDatabaseContext, type DatabaseContext } from "@bot/db";
import type { BotConfig } from "@bot/types";
import { getErrorMessage } from "@bot/utils/errors";

/**
 * Load Slack credentials from database if not in env config
 */
const loadSlackCredentialsFromDb = async (
  config: BotConfig,
  db: DatabaseContext
): Promise<BotConfig> => {
  // If already configured from env, use those
  if (config.slack.appToken && config.slack.signingSecret) {
    return config;
  }

  // Try to load from database
  const dbAppToken = await db.getSlackAppToken();
  const dbSigningSecret = await db.getSlackSigningSecret();

  return {
    ...config,
    slack: {
      appToken: config.slack.appToken ?? dbAppToken ?? undefined,
      signingSecret: config.slack.signingSecret ?? dbSigningSecret ?? undefined,
    },
  };
};

// 1. Initialize logic (runs once when the server starts)
export const initBot = async (): Promise<BotContext> => {
  configureAiSdk();
  initializeDevtools();

  const envConfig = loadConfig();
  const db = createDatabaseContext();

  // Load Slack credentials from DB if not in env
  const config = await loadSlackCredentialsFromDb(envConfig, db);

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
