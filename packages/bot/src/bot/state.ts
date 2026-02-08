/**
 * Bot Context Management
 * Handles bot context creation and initialization
 */

import { createAIClient } from "@bot/ai/client";
import { type DatabaseContext, isSlackApiKey } from "@bot/db";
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
import { createSlackManager } from "./state/slack.mutable";

export interface BotStatus {
  running: boolean;
  slackConnected: boolean;
  jiraConnected: boolean;
  githubConnected: boolean;
  aiModel: string | null;
}

export interface BotContext {
  slack: App | null;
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
  markSlackStarted: () => void;
  restartSlack: () => Promise<void>;
  getStatus: () => BotStatus;
}

const createSlackInstallationLookup =
  (db: DatabaseContext) => async (teamId: string) => {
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
  };

export const createBot = (
  config: BotConfig,
  db: DatabaseContext
): BotContext => {
  const getInstallation = createSlackInstallationLookup(db);

  const slackManager = createSlackManager(getInstallation, {
    appToken: config.slack.appToken,
    signingSecret: config.slack.signingSecret,
  });

  const ai = createAIClient(config.ai.apiKey, config.ai.model);
  const runtime = createRuntimeState();
  const defaultRepos = buildDefaultRepos(config.github);

  // Forward reference so restartSlack can re-register handlers on `bot`
  const bot: BotContext = {
    get slack() {
      return slackManager.getApp();
    },
    ai,
    config,
    db,
    runtime,
    defaultRepos,
    getGitHubClient: (teamId) => createGitHubClientForTeam(teamId, config, db),
    getJiraClient: (teamId, options) =>
      createJiraClientForTeam(teamId, config, db, options),
    stop: () => slackManager.stop(),
    markSlackStarted: () => slackManager.markStarted(),
    restartSlack: async () => {
      // Dynamic import to avoid circular dependency with handlers
      const { setupHandlers } = await import("@bot/bot/handlers");
      return slackManager.restart(config.slack, db, () => setupHandlers(bot));
    },
    getStatus: () => ({
      running: slackManager.isStarted(),
      slackConnected: slackManager.isStarted(),
      jiraConnected: Boolean(config.jira.basic?.host),
      githubConnected: Boolean(config.github.token),
      aiModel: config.ai.model ?? null,
    }),
  };

  return bot;
};

export const initializeOrganizations = (bot: BotContext): Promise<BotContext> =>
  initializeOrganizationsInternal(bot);

export const seedEnvIntegrations = (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext
): Promise<void> => seedEnvIntegrationsInternal(teamId, config, db);
