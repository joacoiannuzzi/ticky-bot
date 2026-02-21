/**
 * Ticky Bot - Main Entry Point
 * AI-powered bot that creates Jira tickets from Slack conversations and GitHub context
 */

import { initializeDevtools } from "@bot/ai/devtools";
import { configureAiSdk } from "@bot/ai-sdk-config.mutable";
import { setupHandlers } from "@bot/bot/handlers";
import { startBot } from "@bot/bot/startup";
import { createBot } from "@bot/bot/state";
import { loadConfig } from "@bot/config";
import { createDatabaseContext, type DatabaseContext } from "@bot/db";
import { createBotManager } from "@bot/manager";
import type { BotConfig } from "@bot/types";
import { type AppError, createConfigError } from "@bot/utils/errors";
import { ResultAsync } from "neverthrow";

export type { BotContext } from "@bot/bot/state";
export type { BotManager, BotStatus } from "@bot/manager";

import type { BotContext } from "@bot/bot/state";
import type { BotManager } from "@bot/manager";

/**
 * Load Slack credentials from database if not in env config
 */
const loadSlackCredentialsFromDb = async (
  config: BotConfig,
  db: DatabaseContext
): Promise<BotConfig> => {
  // Try to load from database first, fall back to env vars
  const dbAppToken = await db.getSlackAppToken();
  const dbSigningSecret = await db.getSlackSigningSecret();

  return {
    ...config,
    slack: {
      ...config.slack,
      appToken: dbAppToken ?? config.slack.appToken,
      signingSecret: dbSigningSecret ?? config.slack.signingSecret,
    },
  };
};

/**
 * Initialize a fresh bot instance (creates config, db, slack app, handlers).
 * Returns a ResultAsync so the BotManager can store the error on failure
 * instead of crashing the process.
 */
const initBot = (): ResultAsync<BotContext, AppError> =>
  ResultAsync.fromPromise(
    (async (): Promise<BotContext> => {
      configureAiSdk();
      initializeDevtools();

      const envConfig = loadConfig();
      const db = createDatabaseContext();

      // Clean up any sessions left running from a previous crash
      const orphanedCount = await db.failOrphanedSessions();
      if (orphanedCount > 0) {
        console.log(
          `Cleaned up ${String(orphanedCount)} orphaned agent session(s)`
        );
      }

      // Load Slack settings from DB if not in env
      // AI settings are resolved per-request so users can configure them at runtime
      const config = await loadSlackCredentialsFromDb(envConfig, db);

      return createBot(config, db);
    })(),
    (error) => createConfigError("Failed to initialize bot", error)
  ).andThen((bot) => {
    setupHandlers(bot);
    return startBot(bot).map(() => {
      console.log("🤖 Ticky Bot is running inside TanStack Start (Bun)");
      return bot;
    });
  });

export const botManager: BotManager = createBotManager(initBot);
