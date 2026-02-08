/**
 * Bot Context Management
 * Handles bot context creation and initialization
 */

import { createAIClient } from "@bot/ai/client";
import { type DatabaseContext, isSlackApiKey } from "@bot/db";
import { createSlackApp, stopSlackApp } from "@bot/slack/app";
import type { BotConfig } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { App } from "@slack/bolt";
import type { LanguageModel } from "ai";
import type { ResultAsync } from "neverthrow";
import {
  createGitHubClientForTeam,
  createJiraClientForTeam,
  type JiraClientResult,
} from "./state/clients";
import {
  buildDefaultRepos,
  initializeOrganizations as initializeOrganizationsInternal,
} from "./state/repos";
import { createRuntimeState, type RuntimeState } from "./state/runtime.mutable";
import { seedEnvIntegrations as seedEnvIntegrationsInternal } from "./state/seeds";

export interface BotContext {
  slack: App;
  ai: LanguageModel;
  config: BotConfig;
  db: DatabaseContext;
  runtime: RuntimeState;
  defaultRepos: Array<{ owner: string; repo: string }>;
  getGitHubClient: (teamId: string) => ResultAsync<Octokit, AppError>;
  getJiraClient: (
    teamId: string,
    options?: { forceRefresh?: boolean }
  ) => ResultAsync<JiraClientResult, AppError>;
  stop: () => Promise<void>;
}

export const createBot = (
  config: BotConfig,
  db: DatabaseContext
): BotContext => {
  const slack = createSlackApp({
    appToken: config.slack.appToken,
    signingSecret: config.slack.signingSecret,
    botToken: config.slack.botToken,
    getInstallation: async (teamId) => {
      const org = await db.getOrganizationBySlackTeam(teamId);
      if (!org) {
        return null;
      }

      // Check for API key first
      const apiKey = await db.getOrganizationApiKey(org.id, "slack");
      if (apiKey && isSlackApiKey(apiKey)) {
        return {
          botToken: apiKey.botToken,
          botUserId: null,
        };
      }

      // Fall back to installed bot token
      return {
        botToken: org.slackBotToken,
        botUserId: org.slackBotUserId,
      };
    },
  });
  const ai = createAIClient(config.ai.apiKey, config.ai.model);
  const runtime = createRuntimeState();
  const defaultRepos = buildDefaultRepos(config.github);

  return {
    slack,
    ai,
    config,
    db,
    runtime,
    defaultRepos,
    getGitHubClient: (teamId) => createGitHubClientForTeam(teamId, config, db),
    getJiraClient: (teamId, options) =>
      createJiraClientForTeam(teamId, config, db, options),
    stop: async () => {
      await stopSlackApp(slack);
    },
  };
};

export const initializeOrganizations = (bot: BotContext): Promise<BotContext> =>
  initializeOrganizationsInternal(bot);

export const seedEnvIntegrations = (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext
): Promise<void> => seedEnvIntegrationsInternal(teamId, config, db);
