/**
 * Application Configuration
 * Handles environment variable loading and validation
 */

import { env } from "@ticky-bot/env/server";
import type { BotConfig } from "./types";

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): BotConfig {
  return {
    slack: {
      botToken: env.SLACK_BOT_TOKEN,
      appToken: env.SLACK_APP_TOKEN,
      signingSecret: env.SLACK_SIGNING_SECRET,
    },
    github: {
      repos: env.GITHUB_REPOS,
      organizations: env.GITHUB_ORGS,
      token: env.GITHUB_TOKEN,
    },
    jira: {
      basic:
        env.JIRA_HOST && env.JIRA_EMAIL && env.JIRA_API_TOKEN
          ? {
              host: env.JIRA_HOST,
              email: env.JIRA_EMAIL,
              apiToken: env.JIRA_API_TOKEN,
            }
          : undefined,
    },
    ai: {
      apiKey: env.OPENROUTER_API_KEY,
      model: env.AI_MODEL,
    },
  };
}
