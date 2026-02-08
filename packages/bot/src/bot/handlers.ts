/**
 * Bot Event Handlers
 * Sets up Slack event handlers
 */

import { CANCEL_AGENT_ACTION_ID } from "@bot/slack/messages";
import type { BotContext } from "./state";
import {
  getRepoSettingsActionId,
  getRepoSettingsOptionActionIds,
  getRepoSettingsViewId,
  handleOpenRepoSettings,
  handleRepoSettingsOptions,
  handleRepoSettingsSubmit,
} from "./workflows/repo-settings";
import { handleSetupCommand } from "./workflows/setup";
import { handleTicketRequestWithReactions } from "./workflows/ticket-creation";
import { handleCancelAgent } from "./workflows/ticket-creation-actions";

/**
 * Setup Slack event handlers
 */
export function setupHandlers(bot: BotContext): void {
  // Handle app mentions
  bot.slack.event("app_mention", async ({ event, client }) => {
    const result = await handleTicketRequestWithReactions(bot, event, client);
    if (result.isErr()) {
      console.error("Failed to handle ticket request:", result.error);
    }
  });

  bot.slack.command("/ticky-bot-setup", async (args) => {
    const result = await handleSetupCommand(bot, args);
    if (result.isErr()) {
      console.error("Failed to handle setup command:", result.error);
    }
  });

  const repoOptionActions = getRepoSettingsOptionActionIds();

  bot.slack.action(getRepoSettingsActionId(), async (args) => {
    const result = await handleOpenRepoSettings(bot, args);
    if (result.isErr()) {
      console.error("Failed to open repo settings:", result.error);
    }
  });

  // Handle cancel agent button
  bot.slack.action(CANCEL_AGENT_ACTION_ID, async (args) => {
    await handleCancelAgent(bot, args);
  });

  bot.slack.options(repoOptionActions.orgs, async (args) => {
    const result = await handleRepoSettingsOptions(bot, args);
    if (result.isErr()) {
      console.error("Failed to load org options:", result.error);
    }
  });

  bot.slack.options(repoOptionActions.repos, async (args) => {
    const result = await handleRepoSettingsOptions(bot, args);
    if (result.isErr()) {
      console.error("Failed to load repo options:", result.error);
    }
  });

  bot.slack.view(getRepoSettingsViewId(), async (args) => {
    const result = await handleRepoSettingsSubmit(bot, args);
    if (result.isErr()) {
      console.error("Failed to save repo settings:", result.error);
    }
  });
}
