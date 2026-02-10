/**
 * Application Configuration
 * Handles environment variable loading and validation
 */

import { env } from "@ticky-bot/env/server";
import type { BotConfig } from "./types";

const parseCommaSeparated = (
  value: string | undefined
): readonly string[] | undefined => {
  if (!value) {
    return undefined;
  }
  const items = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
};

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): BotConfig {
  // Support legacy OPENROUTER_API_KEY for backwards compatibility
  const aiApiKey = env.AI_API_KEY ?? env.OPENROUTER_API_KEY;

  return {
    slack: {
      appToken: env.SLACK_APP_TOKEN,
      botToken: env.SLACK_BOT_TOKEN,
      signingSecret: env.SLACK_SIGNING_SECRET,
    },
    github: {
      token: env.GITHUB_TOKEN,
      allowedOrgs: parseCommaSeparated(env.GITHUB_ORGS),
      allowedRepos: parseCommaSeparated(env.GITHUB_REPOS),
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
      provider: env.AI_PROVIDER,
      apiKey: aiApiKey,
      model: env.AI_MODEL,
    },
  };
}
