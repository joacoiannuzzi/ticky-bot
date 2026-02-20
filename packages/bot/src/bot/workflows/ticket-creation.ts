/**
 * Ticket Creation Workflow
 * Handles the main ticket creation process
 */

import { generateTicketWithAgent } from "@bot/ai/ticket-creator-agent";
import { postError, postMessage } from "@bot/slack/messages";
import { getThreadContext, getUserEmail } from "@bot/slack/threads";
import {
  type AppError,
  createSlackError,
  getErrorMessage,
} from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { AppMentionEvent, WebClient } from "@slack/web-api";
import { err, errAsync, okAsync, ResultAsync } from "neverthrow";
import type { AIModelInfo, BotContext } from "../state";
import {
  type JiraClientResult,
  normalizeJiraClientResult,
} from "../state/clients";
import { getHelpMessage } from "./help";
import {
  showCancelled,
  showCompletion,
  showError,
  showProcessing,
} from "./reactions";
import {
  AgentCancelledError,
  createCancellationGuard,
  isAgentCancelledError,
} from "./ticket-creation-cancellation";
import { resolveProjectAndRepo } from "./ticket-creation-clarification";
import { prefetchAgentData } from "./ticket-creation-prefetch";
import { fetchProjectsWithRefresh } from "./ticket-creation-projects";
import { loadRepositoriesForRequest } from "./ticket-creation-repo-loader";
import {
  clearStatusMessage,
  createStatusUpdater,
} from "./ticket-creation-status";
import { getTeamIdFromEvent } from "./ticket-creation-utils";

interface TicketRequestParams {
  readonly bot: BotContext;
  readonly event: AppMentionEvent;
  readonly client: WebClient;
  readonly teamId: string;
  readonly statusMessageTs: string | undefined;
  readonly updateStatus: (text: string) => Promise<void>;
  readonly abortController: AbortController;
  readonly isCancelled: () => Promise<boolean>;
  readonly assertNotCancelled: () => Promise<void>;
  readonly clearCancellation: () => Promise<void>;
}

const checkCancellation = (
  params: TicketRequestParams
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(params.assertNotCancelled(), (e) =>
    createSlackError("Operation cancelled", e)
  );

const checkIfCancelledAfterError =
  (params: TicketRequestParams) =>
  (error: AppError): ResultAsync<void, AppError> =>
    ResultAsync.fromSafePromise(params.isCancelled()).andThen(
      (wasCancelled) => {
        if (params.abortController.signal.aborted || wasCancelled) {
          console.log("🛑 Agent was cancelled");
          return err(
            createSlackError("Agent was cancelled", new AgentCancelledError())
          );
        }
        return err(error);
      }
    );

const cleanupOnError =
  (params: TicketRequestParams) =>
  (error: AppError): ResultAsync<void, AppError> =>
    ResultAsync.fromSafePromise(
      params.updateStatus("❌ Failed to create ticket.")
    )
      .andThen(() =>
        ResultAsync.fromSafePromise(
          clearStatusMessage(
            params.bot.runtime.reactions,
            params.client,
            params.event.channel,
            params.statusMessageTs
          )
        )
      )
      .andThen(() => err(error));

const loadClients = (
  params: TicketRequestParams
): ResultAsync<
  {
    readonly githubClient: Octokit;
    readonly jiraClientResult: JiraClientResult;
  },
  AppError
> =>
  params.bot.getGitHubClient(params.teamId).andThen((githubClient) =>
    params.bot.getJiraClient(params.teamId).map((jiraClient) => ({
      githubClient,
      jiraClientResult: normalizeJiraClientResult(
        jiraClient,
        params.bot.config.jira.basic?.host
      ),
    }))
  );

const handleTicketResult = (
  params: TicketRequestParams,
  result: {
    readonly issue: { readonly key: string; readonly self: string } | null;
  }
): ResultAsync<void, AppError> => {
  if (!result.issue) {
    return ResultAsync.fromSafePromise(
      clearStatusMessage(
        params.bot.runtime.reactions,
        params.client,
        params.event.channel,
        params.statusMessageTs
      )
    );
  }

  console.log(`\n${"=".repeat(80)}`);
  console.log("✅ TICKET CREATED");
  console.log("=".repeat(80));
  console.log(`\n🎫 Ticket: ${result.issue.key}`);
  console.log(`🔗 URL: ${result.issue.self}`);
  console.log(`\n${"=".repeat(80)}\n`);

  return ResultAsync.fromSafePromise(
    clearStatusMessage(
      params.bot.runtime.reactions,
      params.client,
      params.event.channel,
      params.statusMessageTs
    )
  ).map(() => {
    console.log("✅ Ticket created successfully!");
    return undefined;
  });
};

const getValidatedAI = (
  params: TicketRequestParams,
  organizationId?: string
): ResultAsync<AIModelInfo, AppError> =>
  params.bot
    .getAIModelInfo(organizationId)
    .mapErr((error) =>
      createSlackError(
        "AI is not configured. Please configure the AI provider in Admin Settings or set AI_API_KEY environment variable.",
        error
      )
    );

const resolveOrganizationId = (
  params: TicketRequestParams
): ResultAsync<string, AppError> =>
  ResultAsync.fromPromise(
    params.bot.db.resolveOrganization(params.teamId),
    (error) => createSlackError("Failed to look up organization", error)
  ).andThen((org) =>
    org
      ? okAsync(org.id)
      : errAsync(
          createSlackError(
            "No organization found for this Slack team",
            new Error("Organization not found")
          )
        )
  );

const createSessionRecord = (
  params: TicketRequestParams,
  sessionId: string,
  organizationId: string,
  aiInfo: AIModelInfo
): ResultAsync<void, AppError> => {
  const userId = params.event.user;
  const emailResult = userId
    ? getUserEmail(params.client, userId)
    : okAsync<string | undefined, never>(undefined);

  return emailResult.andThen((slackUserEmail) =>
    ResultAsync.fromPromise(
      params.bot.db.createAgentSession({
        id: sessionId,
        organizationId,
        model: aiInfo.modelId,
        provider: aiInfo.provider,
        slackChannelId: params.event.channel,
        slackThreadTs: params.event.ts,
        slackUserId: userId,
        slackUserEmail,
        startedAt: new Date(),
      }),
      (error) => createSlackError("Failed to create agent session", error)
    )
  );
};

const runTicketWorkflow = (
  params: TicketRequestParams
): ResultAsync<void, AppError> => {
  const sessionId = crypto.randomUUID();
  const startTime = Date.now();

  return resolveOrganizationId(params)
    .andThen((organizationId) =>
      getValidatedAI(params, organizationId).andThen((aiInfo) =>
        createSessionRecord(params, sessionId, organizationId, aiInfo).map(
          () => ({ aiInfo, organizationId })
        )
      )
    )
    .andThen(({ aiInfo, organizationId }) =>
      checkCancellation(params).map(() => ({ aiInfo, organizationId }))
    )
    .andThen(({ aiInfo, organizationId }) =>
      getThreadContext(params.client, params.event).map((thread) => ({
        aiInfo,
        organizationId,
        thread,
      }))
    )
    .andThen(({ aiInfo, organizationId, thread }) => {
      console.log(`   Found ${thread.messages.length} messages in thread`);
      return loadClients(params).map((clients) => ({
        aiInfo,
        organizationId,
        thread,
        ...clients,
      }));
    })
    .andThen(
      ({ aiInfo, organizationId, thread, githubClient, jiraClientResult }) =>
        loadRepositoriesForRequest({
          bot: params.bot,
          teamId: params.teamId,
          githubClient,
          updateStatus: params.updateStatus,
        }).map((reposToExplore) => ({
          aiInfo,
          organizationId,
          thread,
          githubClient,
          jiraClientResult,
          reposToExplore,
        }))
    )
    .andThen((ctx) =>
      ResultAsync.fromSafePromise(
        params.updateStatus(":hourglass_flowing_sand: Loading Jira projects...")
      ).map(() => ctx)
    )
    .andThen(
      ({
        aiInfo,
        organizationId,
        thread,
        githubClient,
        jiraClientResult,
        reposToExplore,
      }) => {
        console.log("📋 Fetching available projects from Jira...");
        return fetchProjectsWithRefresh({
          bot: params.bot,
          teamId: params.teamId,
          jiraClient: jiraClientResult,
        }).map(({ jiraClient, projects }) => ({
          aiInfo,
          organizationId,
          thread,
          githubClient,
          jiraClient,
          reposToExplore,
          availableProjects: projects,
        }));
      }
    )
    .andThen((ctx) =>
      // Pre-resolve project/repo selection without LLM
      resolveProjectAndRepo({
        client: params.client,
        channel: params.event.channel,
        threadTs: params.event.ts,
        thread: ctx.thread,
        projects: ctx.availableProjects,
        repos: ctx.reposToExplore,
        abortSignal: params.abortController.signal,
        updateStatus: params.updateStatus,
      }).map((resolved) => ({ ...ctx, resolved }))
    )
    .andThen((ctx) => {
      // Pre-fetch project metadata when project is resolved
      const { resolved } = ctx;
      if (!resolved) {
        console.log(
          "   ⚠️  Clarification not resolved, falling back to full agent flow"
        );
        return ResultAsync.fromSafePromise(
          Promise.resolve({ ...ctx, prefetchedData: undefined })
        );
      }

      return ResultAsync.fromSafePromise(
        params.updateStatus(
          ":hourglass_flowing_sand: Pre-loading project data..."
        )
      ).andThen(() =>
        prefetchAgentData({
          jiraClient: ctx.jiraClient.client,
          projectKey: resolved.project.key,
        })
          .map((prefetchedData) => ({ ...ctx, prefetchedData }))
          .orElse((prefetchError) => {
            console.error(
              "   ⚠️  Pre-fetch failed, falling back to full agent flow:",
              prefetchError.message
            );
            return ResultAsync.fromSafePromise(
              Promise.resolve({ ...ctx, prefetchedData: undefined })
            );
          })
      );
    })
    .andThen((ctx) => {
      console.log("🤖 AI agent analyzing conversation and creating ticket...");
      return generateTicketWithAgent(
        ctx.aiInfo.model,
        ctx.githubClient,
        ctx.jiraClient.client,
        ctx.thread,
        ctx.reposToExplore,
        ctx.availableProjects,
        params.client,
        params.event.channel,
        params.event.ts,
        ctx.jiraClient.siteUrl,
        params.statusMessageTs,
        (options) =>
          params.bot
            .getJiraClient(params.teamId, options)
            .map((jiraClient) => jiraClient.client),
        params.abortController.signal,
        ctx.prefetchedData
          ? { projectMetadata: ctx.prefetchedData.projectMetadata }
          : undefined,
        ctx.resolved
          ? {
              project: ctx.resolved.project,
              repo: ctx.resolved.repo,
            }
          : undefined
      );
    })
    .andThen((result) => {
      params.bot.runtime.unregisterAgent(params.event.ts);
      const durationMs = Date.now() - startTime;
      const usage = {
        promptTokens: result.tokenUsage.promptTokens,
        completionTokens: result.tokenUsage.completionTokens,
        totalTokens: result.tokenUsage.totalTokens,
        costMicrocents: result.tokenUsage.costMicrocents,
        stepCount: result.stepCount,
        toolUsage: result.toolUsage,
      };

      // Agent returned an error (e.g. ticket extraction failed) — save usage and fail
      if ("error" in result && typeof result.error === "string") {
        const errorMessage = result.error;
        return ResultAsync.fromPromise(
          params.bot.db.failAgentSession(sessionId, errorMessage, usage),
          (dbError) => createSlackError("Failed to fail agent session", dbError)
        ).andThen(() =>
          err(createSlackError(errorMessage, new Error(errorMessage)))
        );
      }

      // Success path — complete the session with full usage data
      return ResultAsync.fromPromise(
        params.bot.db.completeAgentSession(sessionId, {
          ...usage,
          durationMs,
          ticketKeys: result.ticketKeys,
        }),
        (dbError) =>
          createSlackError("Failed to complete agent session", dbError)
      ).andThen(() => handleTicketResult(params, result));
    })
    .orElse((error) => {
      // Update session on failure/cancellation (AI never completed)
      const isCancelled = isAgentCancelledError(error.cause);
      const updateSession = isCancelled
        ? params.bot.db.cancelAgentSession(sessionId)
        : params.bot.db.failAgentSession(sessionId, getErrorMessage(error));

      return ResultAsync.fromPromise(updateSession, () => error).andThen(() =>
        err(error)
      );
    });
};

const runTicketRequest = (
  params: TicketRequestParams
): ResultAsync<void, AppError> => {
  const workflow = runTicketWorkflow(params).orElse((error) => {
    params.bot.runtime.unregisterAgent(params.event.ts);
    return checkIfCancelledAfterError(params)(error).orElse(
      cleanupOnError(params)
    );
  });

  // Ensure clearCancellation is always called (finally equivalent)
  return workflow
    .andThen(() => ResultAsync.fromSafePromise(params.clearCancellation()))
    .orElse((error) =>
      ResultAsync.fromSafePromise(params.clearCancellation()).andThen(() =>
        err(error)
      )
    );
};

const handleHelpRequest = (
  client: WebClient,
  event: AppMentionEvent
): ResultAsync<boolean, AppError> => {
  const mentionText = event.text.trim().toLowerCase();
  if (mentionText !== "help") {
    return okAsync(false);
  }

  return postMessage(client, event.channel, getHelpMessage(), {
    threadTs: event.ts,
  }).map(() => true);
};

const handleTicketRequest = (
  bot: BotContext,
  event: AppMentionEvent,
  client: WebClient
): ResultAsync<void, AppError> => {
  console.log("📥 Processing ticket request...");

  bot.runtime.cancelAgent(event.ts);

  return handleHelpRequest(client, event).andThen((helpHandled) => {
    if (helpHandled) {
      return okAsync(undefined);
    }

    const abortController = bot.runtime.registerAgent(event.ts);
    const teamIdResult = getTeamIdFromEvent(event);
    if (teamIdResult.isErr()) {
      return errAsync(teamIdResult.error);
    }
    const teamId = teamIdResult.value;

    return ResultAsync.fromSafePromise(
      createStatusUpdater({
        tracker: bot.runtime.reactions,
        client,
        event,
      })
    )
      .andThen(({ statusMessageTs, updateStatus }) =>
        ResultAsync.fromSafePromise(
          createCancellationGuard({ bot, event, teamId })
        ).map((cancellationGuard) => ({
          statusMessageTs,
          updateStatus,
          cancellationGuard,
        }))
      )
      .andThen(({ statusMessageTs, updateStatus, cancellationGuard }) =>
        runTicketRequest({
          bot,
          event,
          client,
          teamId,
          statusMessageTs,
          updateStatus,
          abortController,
          isCancelled: cancellationGuard.isCancelled,
          assertNotCancelled: cancellationGuard.assertNotCancelled,
          clearCancellation: cancellationGuard.clear,
        })
      );
  });
};

export const handleTicketRequestWithReactions = (
  bot: BotContext,
  event: AppMentionEvent,
  client: WebClient
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(
    showProcessing(client, event.channel, event.ts),
    (error) =>
      createSlackError(
        `Failed to show processing indicator in ${event.channel}`,
        error
      )
  )
    .andThen(() => handleTicketRequest(bot, event, client))
    .andThen(() =>
      ResultAsync.fromPromise(
        showCompletion(client, event.channel, event.ts),
        (error) =>
          createSlackError(
            `Failed to show completion indicator in ${event.channel}`,
            error
          )
      )
    )
    .orElse((error) => {
      if (isAgentCancelledError(error.cause)) {
        return ResultAsync.fromPromise(
          showCancelled(client, event.channel, event.ts),
          () => error
        ).map(() => undefined);
      }

      console.error("Error handling ticket request:", error);
      return ResultAsync.fromPromise(
        showError(client, event.channel, event.ts),
        () => error
      )
        .andThen(() =>
          postError(
            client,
            event.channel,
            event.ts,
            error instanceof Error ? error : new Error(getErrorMessage(error))
          )
        )
        .mapErr((postErrorErr) => {
          console.error("Failed to post error message:", postErrorErr);
          return error;
        })
        .map(() => undefined);
    });
