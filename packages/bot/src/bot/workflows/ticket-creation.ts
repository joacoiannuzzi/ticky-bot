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
import type { AppMentionEvent, WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";
import { cancelAgent, registerAgent, unregisterAgent } from "../agent-tracker";
import type { BotState } from "../state";
import { normalizeJiraClientResult } from "../state/clients";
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

const runTicketRequest = async (params: {
  bot: BotState;
  event: AppMentionEvent;
  client: WebClient;
  teamId: string;
  statusMessageTs: string | undefined;
  updateStatus: (text: string) => Promise<void>;
  abortController: AbortController;
  isCancelled: () => Promise<boolean>;
  assertNotCancelled: () => Promise<void>;
  clearCancellation: () => Promise<void>;
}): Promise<void> => {
  try {
    await params.assertNotCancelled();

    const threadResult = await getThreadContext(params.client, params.event);
    if (threadResult.isErr()) {
      throw threadResult.error;
    }
    const thread = threadResult.value;
    console.log(`   Found ${thread.messages.length} messages in thread`);

    const githubClient = await params.bot.getGitHubClient(params.teamId);
    const jiraClientResult = normalizeJiraClientResult(
      await params.bot.getJiraClient(params.teamId),
      params.bot.config.jira.basic?.host
    );

    const reposToExplore = await loadRepositoriesForRequest({
      bot: params.bot,
      teamId: params.teamId,
      githubClient,
      updateStatus: params.updateStatus,
    });

    await params.updateStatus(
      ":hourglass_flowing_sand: Loading Jira projects..."
    );

    console.log("📋 Fetching available projects from Jira...");
    const {
      jiraClient: resolvedJiraClientResult,
      projects: availableProjects,
    } = await fetchProjectsWithRefresh({
      bot: params.bot,
      teamId: params.teamId,
      jiraClient: jiraClientResult,
    });
    const resolvedJiraClient = resolvedJiraClientResult.client;
    const resolvedJiraSiteUrl = resolvedJiraClientResult.siteUrl;

    console.log("🤖 AI agent analyzing conversation and creating ticket...");

    const agentResult = await generateTicketWithAgent(
      params.bot.ai,
      githubClient,
      resolvedJiraClient,
      thread,
      reposToExplore,
      availableProjects,
      params.client,
      params.event.channel,
      params.event.ts,
      resolvedJiraSiteUrl,
      params.statusMessageTs,
      (options) =>
        params.bot
          .getJiraClient(params.teamId, options)
          .then((result) => result.client),
      params.abortController.signal
    );

    unregisterAgent(params.event.ts);

    if (agentResult.isErr()) {
      throw agentResult.error;
    }

    const result = agentResult.value;

    if (!result.issue) {
      await clearStatusMessage(
        params.client,
        params.event.channel,
        params.statusMessageTs
      );
      return;
    }

    console.log(`\n${"=".repeat(80)}`);
    console.log("✅ TICKET CREATED");
    console.log("=".repeat(80));
    console.log(`\n🎫 Ticket: ${result.issue.key}`);
    console.log(`🔗 URL: ${result.issue.self}`);
    console.log(`\n${"=".repeat(80)}\n`);

    await clearStatusMessage(
      params.client,
      params.event.channel,
      params.statusMessageTs
    );

    console.log("✅ Ticket created successfully!");
  } catch (error) {
    unregisterAgent(params.event.ts);

    const wasCancelled =
      params.abortController.signal.aborted || (await params.isCancelled());
    if (wasCancelled) {
      console.log("🛑 Agent was cancelled");
      throw new AgentCancelledError();
    }

    await params.updateStatus("❌ Failed to create ticket.");
    await clearStatusMessage(
      params.client,
      params.event.channel,
      params.statusMessageTs
    );
    throw error;
  } finally {
    await params.clearCancellation();
  }
};

const handleHelpRequest = async (
  client: WebClient,
  event: AppMentionEvent
): Promise<boolean> => {
  const mentionText = event.text.trim().toLowerCase();
  if (mentionText !== "help") {
    return false;
  }

  const helpResult = await postMessage(
    client,
    event.channel,
    getHelpMessage(),
    {
      threadTs: event.ts,
    }
  );
  if (helpResult.isErr()) {
    throw helpResult.error;
  }

  return true;
};

const handleTicketRequest = async (
  bot: BotState,
  event: AppMentionEvent,
  client: WebClient
): Promise<void> => {
  console.log("📥 Processing ticket request...");

  cancelAgent(event.ts);

  const helpHandled = await handleHelpRequest(client, event);
  if (helpHandled) {
    return;
  }

  const abortController = registerAgent(event.ts);
  const { statusMessageTs, updateStatus } = await createStatusUpdater({
    client,
    event,
  });
  const teamId = getTeamIdFromEvent(event);
  const cancellationGuard = await createCancellationGuard({
    bot,
    event,
    teamId,
  });

  await runTicketRequest({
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
  });
};

export const handleTicketRequestWithReactions = (
  bot: BotState,
  event: AppMentionEvent,
  client: WebClient
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(
    showProcessing(client, event.channel, event.ts),
    (error) =>
      createSlackError("Failed to show processing indicator", error, {
        channel: event.channel,
      })
  )
    .andThen(() =>
      ResultAsync.fromPromise(
        handleTicketRequest(bot, event, client),
        (error) =>
          error instanceof Error
            ? createSlackError(error.message, error)
            : createSlackError("Unknown error during ticket creation", error)
      )
    )
    .andThen(() =>
      ResultAsync.fromPromise(
        showCompletion(client, event.channel, event.ts),
        (error) =>
          createSlackError("Failed to show completion indicator", error, {
            channel: event.channel,
          })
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
