/**
 * Ticket Creation Workflow
 * Handles the main ticket creation process
 */

import { generateTicketWithAgent } from "@bot/ai/ticket-creator-agent";
import { postError, postMessage } from "@bot/slack/messages";
import { getThreadContext } from "@bot/slack/threads";
import {
  type AppError,
  createSlackError,
  getErrorMessage,
} from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { AppMentionEvent, WebClient } from "@slack/web-api";
import type { LanguageModel } from "ai";
import { err, errAsync, okAsync, ResultAsync } from "neverthrow";
import type { BotContext } from "../state";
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
  params: TicketRequestParams
): ResultAsync<LanguageModel, AppError> =>
  params.bot
    .getAIModel()
    .mapErr((error) =>
      createSlackError(
        "AI is not configured. Please configure the AI provider in Admin Settings or set AI_API_KEY environment variable.",
        error
      )
    );

const runTicketWorkflow = (
  params: TicketRequestParams
): ResultAsync<void, AppError> =>
  getValidatedAI(params)
    .andThen((ai) => checkCancellation(params).map(() => ({ ai })))
    .andThen(({ ai }) =>
      getThreadContext(params.client, params.event).map((thread) => ({
        ai,
        thread,
      }))
    )
    .andThen(({ ai, thread }) => {
      console.log(`   Found ${thread.messages.length} messages in thread`);
      return loadClients(params).map((clients) => ({ ai, thread, ...clients }));
    })
    .andThen(({ ai, thread, githubClient, jiraClientResult }) =>
      ResultAsync.fromSafePromise(
        loadRepositoriesForRequest({
          bot: params.bot,
          teamId: params.teamId,
          githubClient,
          updateStatus: params.updateStatus,
        })
      ).map((reposToExplore) => ({
        ai,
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
      ({ ai, thread, githubClient, jiraClientResult, reposToExplore }) => {
        console.log("📋 Fetching available projects from Jira...");
        return fetchProjectsWithRefresh({
          bot: params.bot,
          teamId: params.teamId,
          jiraClient: jiraClientResult,
        }).map(({ jiraClient, projects }) => ({
          ai,
          thread,
          githubClient,
          jiraClient,
          reposToExplore,
          availableProjects: projects,
        }));
      }
    )
    .andThen((ctx) => {
      console.log("🤖 AI agent analyzing conversation and creating ticket...");
      return ResultAsync.fromSafePromise(
        generateTicketWithAgent(
          ctx.ai,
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
          async (options) => {
            const result = await params.bot.getJiraClient(
              params.teamId,
              options
            );
            if (result.isErr()) {
              throw result.error;
            }
            return result.value.client;
          },
          params.abortController.signal
        )
      );
    })
    .andThen((agentResult) => {
      params.bot.runtime.unregisterAgent(params.event.ts);
      return agentResult;
    })
    .andThen((result) => handleTicketResult(params, result));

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
