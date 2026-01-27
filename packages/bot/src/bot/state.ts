/**
 * Bot State Management
 * Handles bot state creation and initialization
 */

import { createAIClient } from "@bot/ai/client";
import type { DatabaseContext } from "@bot/db";
import { createSlackApp, stopSlackApp } from "@bot/slack/app";
import type { BotConfig } from "@bot/types";
import type { Octokit } from "@octokit/rest";
import type { App } from "@slack/bolt";
import type { LanguageModel } from "ai";
import type { Version3Client } from "jira.js";
import {
  createGitHubClientForTeam,
  createJiraClientForTeam,
} from "./state/clients";
import {
  buildDefaultRepos,
  initializeOrganizations as initializeOrganizationsInternal,
} from "./state/repos";
import { seedEnvIntegrations as seedEnvIntegrationsInternal } from "./state/seeds";

export interface BotState {
  slack: App;
  ai: LanguageModel;
  config: BotConfig;
  db: DatabaseContext;
  defaultRepos: Array<{ owner: string; repo: string }>;
  getGitHubClient: (teamId: string) => Promise<Octokit>;
  getJiraClient: (
    teamId: string,
    options?: { forceRefresh?: boolean }
  ) => Promise<Version3Client>;
  stop: () => Promise<void>;
}

export const createBot = (config: BotConfig, db: DatabaseContext): BotState => {
  const slack = createSlackApp({
    appToken: config.slack.appToken,
    signingSecret: config.slack.signingSecret,
    botToken: config.slack.botToken,
    getInstallation: async (teamId) => {
      const org = await db.getOrganizationBySlackTeam(teamId);
      if (!org) {
        return null;
      }
      return {
        botToken: org.slackBotToken,
        botUserId: org.slackBotUserId,
      };
    },
  });
  const ai = createAIClient(config.ai.apiKey, config.ai.model);

  const defaultRepos = buildDefaultRepos(config.github);

  return {
    slack,
    ai,
    config,
    db,
    defaultRepos,
    getGitHubClient: (teamId) => createGitHubClientForTeam(teamId, config, db),
    getJiraClient: (teamId, options) =>
      createJiraClientForTeam(teamId, config, db, options),
    stop: async () => {
      await stopSlackApp(slack);
    },
  };
};

export const initializeOrganizations = (bot: BotState): Promise<BotState> =>
  initializeOrganizationsInternal(bot);

export const seedEnvIntegrations = (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext
): Promise<void> => seedEnvIntegrationsInternal(teamId, config, db);
