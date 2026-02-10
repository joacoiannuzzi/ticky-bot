/**
 * Bot Context Management
 * Handles bot context creation and initialization
 */

import { createAIClient } from "@bot/ai/client";
import { type DatabaseContext, isSlackApiKey } from "@bot/db";
import { createSlackApp, stopSlackApp } from "@bot/slack/app";
import type { BotConfig } from "@bot/types";
import { type AppError, createConfigError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { App } from "@slack/bolt";
import type { LanguageModel } from "ai";
import {
  errAsync,
  okAsync,
  ResultAsync as RA,
  type ResultAsync,
} from "neverthrow";
import {
  createGitHubClientForTeam,
  createJiraClientForTeam,
  type JiraClientResult,
} from "./state/clients";
import { createRuntimeState, type RuntimeState } from "./state/runtime.mutable";

export interface AIModelInfo {
  readonly model: LanguageModel;
  readonly modelId: string;
  readonly provider: string;
}

export interface BotContext {
  slack: App | null;
  config: BotConfig;
  db: DatabaseContext;
  runtime: RuntimeState;
  getAIModel: () => ResultAsync<LanguageModel, AppError>;
  getAIModelInfo: () => ResultAsync<AIModelInfo, AppError>;
  getGitHubClient: (teamId: string) => ResultAsync<Octokit, AppError>;
  getJiraClient: (
    teamId: string,
    options?: { forceRefresh?: boolean }
  ) => ResultAsync<JiraClientResult, AppError>;
  stop: () => Promise<void>;
}

const createSlackInstallationLookup =
  (config: BotConfig, db: DatabaseContext) => async (teamId: string) => {
    const org = await db.getOrganizationBySlackTeam(teamId);

    if (org) {
      // 1. OAuth — installed bot token on the org record
      if (org.slackBotToken) {
        return {
          botToken: org.slackBotToken,
          botUserId: org.slackBotUserId,
        };
      }

      // 2. API key — per-org Slack API key
      const apiKey = await db.getOrganizationApiKey(org.id, "slack");
      if (apiKey && isSlackApiKey(apiKey)) {
        return {
          botToken: apiKey.botToken,
          botUserId: apiKey.botUserId,
        };
      }
    }

    // 3. Env var fallback (single-workspace setup)
    if (config.slack.botToken) {
      return {
        botToken: config.slack.botToken,
        botUserId: null,
      };
    }

    return null;
  };

const DEFAULT_MODELS: Record<string, string> = {
  openrouter: "openai/gpt-5.2",
  openai: "gpt-5.2",
};

/**
 * Resolve AI settings by checking database first, falling back to config.
 * This allows users to configure AI provider/key/model via the admin UI
 * and have those settings take effect on the next request.
 */
const resolveAIModelInfo = (
  config: BotConfig,
  db: DatabaseContext
): ResultAsync<AIModelInfo, AppError> =>
  RA.fromPromise(db.getAISettings(), (error) =>
    createConfigError("Failed to load AI settings from database", error)
  ).andThen((dbSettings) => {
    const provider = dbSettings.provider ?? config.ai.provider;
    const apiKey = dbSettings.apiKey ?? config.ai.apiKey;
    const model = dbSettings.model ?? config.ai.model ?? undefined;
    const modelId = model ?? DEFAULT_MODELS[provider] ?? "unknown";

    const client = createAIClient(provider, apiKey, model);
    if (!client) {
      return errAsync(
        createConfigError(
          "AI is not configured. Please configure the AI provider in Admin Settings or set AI_API_KEY environment variable.",
          new Error("AI not configured")
        )
      );
    }
    return okAsync({ model: client, modelId, provider });
  });

export const createBot = (
  config: BotConfig,
  db: DatabaseContext
): BotContext => {
  const getInstallation = createSlackInstallationLookup(config, db);

  const app = createSlackApp({
    appToken: config.slack.appToken,
    signingSecret: config.slack.signingSecret,
    getInstallation,
  });

  const runtime = createRuntimeState();

  return {
    slack: app,
    config,
    db,
    runtime,
    getAIModel: () => resolveAIModelInfo(config, db).map((info) => info.model),
    getAIModelInfo: () => resolveAIModelInfo(config, db),
    getGitHubClient: (teamId) => createGitHubClientForTeam(teamId, config, db),
    getJiraClient: (teamId, options) =>
      createJiraClientForTeam(teamId, config, db, options),
    stop: async () => {
      if (app) {
        await stopSlackApp(app);
      }
    },
  };
};
