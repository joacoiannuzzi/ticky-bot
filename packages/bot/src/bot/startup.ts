/**
 * Bot Startup
 * Handles bot initialization and startup logging
 */

import { startSlackApp } from "@bot/slack/app";
import type { AppError } from "@bot/utils/errors";
import type { ResultAsync } from "neverthrow";
import type { BotContext } from "./state";

/**
 * Start the bot
 */
export function startBot(bot: BotContext): ResultAsync<void, AppError> {
  return startSlackApp(bot.slack).map(() => {
    console.log("🚀 Ticky Bot is running!");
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
