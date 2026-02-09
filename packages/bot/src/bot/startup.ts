/**
 * Bot Startup
 * Handles bot initialization and startup logging
 */

import { startSlackApp } from "@bot/slack/app";
import { type AppError, createConfigError } from "@bot/utils/errors";
import { errAsync, type ResultAsync } from "neverthrow";
import type { BotContext } from "./state";

/**
 * Start the bot.
 * Returns an error if Slack is not configured — the admin UI can
 * display the message and the user can configure credentials then retry.
 */
export function startBot(bot: BotContext): ResultAsync<void, AppError> {
  if (!bot.slack) {
    return errAsync(
      createConfigError(
        "Slack is not configured. Set SLACK_APP_TOKEN and SLACK_SIGNING_SECRET in environment variables or configure them in Admin Settings, then start the bot.",
        new Error("Slack not configured")
      )
    );
  }

  return startSlackApp(bot.slack).map(() => {
    console.log("🚀 Ticky Bot is running!");
    console.log("   Slack: Connected (Socket Mode)");
    console.log("   Jira: Connected (projects auto-discovered)");
    console.log("   GitHub: Connected");
    console.log(
      `   AI Model: ${bot.config.ai.model || "resolved per-request from DB"}`
    );
    return undefined;
  });
}
