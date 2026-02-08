/**
 * Bot Startup
 * Handles bot initialization and startup logging
 */

import { startSlackApp } from "@bot/slack/app";
import type { AppError } from "@bot/utils/errors";
import { okAsync, type ResultAsync } from "neverthrow";
import type { BotContext } from "./state";

/**
 * Start the bot
 */
export function startBot(bot: BotContext): ResultAsync<void, AppError> {
  const slackStartResult = bot.slack
    ? startSlackApp(bot.slack)
    : okAsync(undefined);

  return slackStartResult.map(() => {
    bot.markSlackStarted();
    console.log("🚀 Ticky Bot is running!");
    console.log(
      bot.slack
        ? "   Slack: Connected (Socket Mode)"
        : "   Slack: Not configured (SLACK_APP_TOKEN/SLACK_SIGNING_SECRET not set)"
    );
    console.log("   Jira: Connected (projects auto-discovered)");
    console.log("   GitHub: Connected");

    if (
      bot.config.github.organizations &&
      bot.config.github.organizations.length > 0
    ) {
      console.log(
        `   Organizations (${bot.config.github.organizations.length}):`
      );
      const orgLines = bot.config.github.organizations.map(
        (org) => `     - ${org}`
      );
      if (orgLines.length > 0) {
        console.log(orgLines.join("\n"));
      }
    }

    if (bot.defaultRepos.length > 0) {
      console.log(`   Monitoring ${bot.defaultRepos.length} repositories`);
      // Only show first 10 repos to avoid cluttering the console
      const reposToShow = bot.defaultRepos.slice(0, 10);
      const repoLines = reposToShow.map(
        (repo) => `     - ${repo.owner}/${repo.repo}`
      );
      if (repoLines.length > 0) {
        console.log(repoLines.join("\n"));
      }
      if (bot.defaultRepos.length > 10) {
        console.log(`     ... and ${bot.defaultRepos.length - 10} more`);
      }
    }

    console.log(
      `   AI Model: ${bot.config.ai.model || "anthropic/claude-3.5-sonnet"}`
    );
    return undefined;
  });
}
