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

export interface StopOptions {
  readonly drainTimeoutMs?: number;
}

export interface BotContext {
  slack: App | null;
  config: BotConfig;
  db: DatabaseContext;
  runtime: RuntimeState;
  getAIModel: (organizationId?: string) => ResultAsync<LanguageModel, AppError>;
  getAIModelInfo: (
    organizationId?: string
  ) => ResultAsync<AIModelInfo, AppError>;
  getGitHubClient: (teamId: string) => ResultAsync<Octokit, AppError>;
  getJiraClient: (
    teamId: string,
    options?: { forceRefresh?: boolean }
  ) => ResultAsync<JiraClientResult, AppError>;
  stop: (options?: StopOptions) => Promise<void>;
}

const createSlackInstallationLookup =
  (config: BotConfig, db: DatabaseContext) => async (teamId: string) => {
    const org = await db.resolveOrganization(teamId);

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
 * Resolve AI settings by merging org-level overrides on top of global settings.
 * Org AI configuration is entirely optional — any field not set at the org level
 * falls through to global DB settings, then env vars, then defaults.
 *
 * Resolution per field (provider, apiKey, model):
 * 1. Org-level setting (if set)
 * 2. Global DB setting (admin UI)
 * 3. Environment variable / config
 * 4. Default
 */
const resolveAIModelInfo = (
  config: BotConfig,
  db: DatabaseContext,
  organizationId?: string
): ResultAsync<AIModelInfo, AppError> =>
  RA.fromPromise(
    (async () => {
      const globalSettings = await db.getAISettings();
      if (!organizationId) {
        return globalSettings;
      }
      const orgSettings = await db.getOrgAISettings(organizationId);
      if (!orgSettings) {
        return globalSettings;
      }
      // Merge: org fields override global fields when set
      return {
        provider: orgSettings.apiKey
          ? (orgSettings.provider ?? globalSettings.provider)
          : globalSettings.provider,
        apiKey: orgSettings.apiKey ?? globalSettings.apiKey,
        model: orgSettings.apiKey
          ? (orgSettings.model ?? globalSettings.model)
          : globalSettings.model,
      };
    })(),
    (error) =>
      createConfigError("Failed to load AI settings from database", error)
  ).andThen((settings) => {
    const provider = settings.provider ?? config.ai.provider;
    const apiKey = settings.apiKey ?? config.ai.apiKey;
    const model = settings.model ?? config.ai.model ?? undefined;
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
    getAIModel: (organizationId?: string) =>
      resolveAIModelInfo(config, db, organizationId).map((info) => info.model),
    getAIModelInfo: (organizationId?: string) =>
      resolveAIModelInfo(config, db, organizationId),
    getGitHubClient: (teamId) => createGitHubClientForTeam(teamId, config, db),
    getJiraClient: (teamId, options) =>
      createJiraClientForTeam(teamId, config, db, options),
    stop: async (options?: StopOptions) => {
      const DEFAULT_DRAIN_TIMEOUT_MS = 100_000;
      const drainTimeoutMs =
        options?.drainTimeoutMs ?? DEFAULT_DRAIN_TIMEOUT_MS;

      if (runtime.getActiveAgentCount() === 0) {
        if (app) {
          await stopSlackApp(app);
        }
        return;
      }

      console.log(
        `Draining ${String(runtime.getActiveAgentCount())} active agent(s) (timeout: ${String(drainTimeoutMs)}ms)...`
      );
      const drained = await runtime.waitForAllAgents(drainTimeoutMs);

      if (drained) {
        console.log("All agents finished gracefully");
        if (app) {
          await stopSlackApp(app);
        }
        return;
      }

      // Timeout — abort remaining agents and notify users
      const entries = runtime.getActiveAgentEntries();
      console.log(
        `Drain timeout: aborting ${String(entries.length)} remaining agent(s)`
      );
      runtime.abortAllAgents();

      // Best-effort Slack notifications before disconnecting
      if (app) {
        await Promise.allSettled(
          entries.map((entry) =>
            app.client.chat.postMessage({
              channel: entry.channelId,
              thread_ts: entry.threadTs,
              text: "This operation was interrupted due to a server restart. Please try again.",
            })
          )
        );
        await stopSlackApp(app);
      }

      // Clean up orphaned DB sessions
      const orphanedCount = await db.failOrphanedSessions();
      if (orphanedCount > 0) {
        console.log(
          `Marked ${String(orphanedCount)} orphaned session(s) as failed`
        );
      }
    },
  };
};
