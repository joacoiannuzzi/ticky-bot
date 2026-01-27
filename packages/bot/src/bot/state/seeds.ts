/**
 * Seeds - No longer needed as OAuth is handled by Better Auth
 * This file is kept for backwards compatibility but functions are no-ops
 */

import type { DatabaseContext } from "@bot/db";
import type { BotConfig } from "@bot/types";

export const seedEnvIntegrations = async (
  _teamId: string,
  _config: BotConfig,
  _db: DatabaseContext
): Promise<void> => {
  // OAuth integrations are now handled by Better Auth
  // Environment-based tokens (GITHUB_TOKEN, JIRA_* vars) are used directly
  // No seeding to database required
};

export const seedEnvGitHubIntegration = async (
  _teamId: string,
  _config: BotConfig,
  _db: DatabaseContext
): Promise<void> => {
  // No-op: GitHub token from env is used directly in client factory
};

export const seedEnvJiraIntegration = async (
  _teamId: string,
  _config: BotConfig,
  _db: DatabaseContext
): Promise<void> => {
  // No-op: Jira basic auth from env is used directly in client factory
};
