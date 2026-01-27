/**
 * AI Ticket Creator Agent
 * Autonomous agent that can explore code and create Jira tickets directly
 */

import { updateStatusMessage } from "@bot/slack/messages";
import type { JiraIssue, SlackThread } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { WebClient } from "@slack/web-api";
import { type LanguageModel, stepCountIs, ToolLoopAgent } from "ai";
import type { Version3Client } from "jira.js";
import { ResultAsync } from "neverthrow";
import { isDevtoolsEnabled } from "./devtools";
import { createAgentContext } from "./ticket-creator-agent-context";
import {
  buildSystemPrompt,
  buildUserPrompt,
} from "./ticket-creator-agent-prompts";
import {
  extractTicketResultFromText,
  hasClarificationRequest,
} from "./ticket-creator-agent-results";
import { toolStatusMessages } from "./ticket-creator-agent-status";
import { createAgentTools } from "./ticket-creator-agent-tools";
import {
  getToolCallName,
  printToolUsageSummary,
  summarizeToolUsage,
  type ToolUsageStats,
} from "./tools/tracker";

export function generateTicketWithAgent(
  model: LanguageModel,
  octokit: Octokit,
  jiraClient: Version3Client,
  thread: SlackThread,
  repos: Array<{ owner: string; repo: string }>,
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>,
  slackClient: WebClient,
  channel: string,
  threadTs: string,
  jiraSiteUrl?: string,
  statusMessageTs?: string,
  getJiraClient?: (options?: {
    forceRefresh?: boolean;
  }) => Promise<Version3Client>,
  abortSignal?: AbortSignal
): ResultAsync<
  {
    issue: JiraIssue | null;
    toolUsage: ToolUsageStats;
  },
  AppError
> {
  const context = createAgentContext(thread);

  const tools = createAgentTools({
    octokit,
    jiraClient,
    availableProjects,
    repos,
    slackClient,
    channel,
    threadTs,
    jiraSiteUrl,
    ...(getJiraClient ? { getJiraClient } : {}),
    ...(statusMessageTs ? { statusMessageTs } : {}),
    minimumFilesRead: context.minimumFilesRead,
    getFilesReadCount: context.getFilesReadCount,
    onFilesRead: context.handleFilesRead,
  });

  const updateStatus = async (
    text: string,
    showCancelButton = true
  ): Promise<void> => {
    if (!statusMessageTs) {
      return;
    }

    const updateResult = await updateStatusMessage(
      slackClient,
      channel,
      statusMessageTs,
      text,
      {
        showCancelButton,
        ...(showCancelButton ? { threadTs } : {}),
      }
    );

    if (updateResult.isErr()) {
      console.error("Failed to update status message:", updateResult.error);
    }
  };

  console.log("🤖 Starting autonomous ticket creation agent...");
  console.log(
    `   Available repositories: ${repos.map((r) => `${r.owner}/${r.repo}`).join(", ")}`
  );
  console.log(
    `   Available projects: ${availableProjects.map((p) => `${p.key} (${p.name})`).join(", ")}`
  );

  const systemPrompt = buildSystemPrompt({ repos, availableProjects });
  const userPrompt = buildUserPrompt({
    conversation: context.conversation,
    requestPermalink: context.requestPermalink,
    availableProjects,
  });

  const devtools = isDevtoolsEnabled();
  const onStepFinish = (step: {
    toolCalls?: readonly unknown[];
    usage?: unknown;
  }) => {
    const toolCalls = Array.isArray(step.toolCalls) ? step.toolCalls : [];
    if (toolCalls.length === 0) {
      return;
    }

    const toolNames = toolCalls.map((toolCall) => getToolCallName(toolCall));
    const toolMessages = toolNames.map(
      (toolName) => `\n🔧 [${toolName}] Tool called`
    );

    console.log(toolMessages.join(""));

    const statusMessages = toolNames
      .map((toolName) => toolStatusMessages[toolName])
      .filter((message): message is string => message !== undefined);

    const latestStatus = statusMessages.at(-1);
    if (latestStatus) {
      const shouldShowCancelButton = !toolNames.includes("createJiraTicket");
      updateStatus(latestStatus, shouldShowCancelButton).catch((error) => {
        console.error("Failed to update status:", error);
      });
    }

    if (devtools && step.usage) {
      console.log(`   📊 Tokens: ${JSON.stringify(step.usage)}`);
    }
  };

  const agent = new ToolLoopAgent({
    model,
    tools,
    stopWhen: stepCountIs(50),
    onStepFinish,
  });

  return ResultAsync.fromPromise(
    agent.generate({
      prompt: `${systemPrompt}\n\n${userPrompt}`,
      ...(abortSignal && { abortSignal }),
    }),
    (error) => {
      if (error instanceof Error && error.name === "AbortError") {
        return createSlackError("Agent was cancelled by user", error);
      }
      return createSlackError(
        `Failed to generate ticket with agent: ${error instanceof Error ? error.message : String(error)}`,
        error
      );
    }
  ).andThen((result) => {
    console.log("\n📊 Agent execution complete");
    console.log(`   Steps taken: ${result.steps.length}`);
    const toolUsage = summarizeToolUsage(result.steps);

    if (hasClarificationRequest(result.text)) {
      console.log("   Agent requested clarification from user");
      printToolUsageSummary(toolUsage);
      return ResultAsync.fromSafePromise(
        Promise.resolve({
          issue: null,
          toolUsage,
        })
      );
    }

    const ticketResult = extractTicketResultFromText(result.text);

    if (!ticketResult?.success) {
      const error = createSlackError(
        "Agent did not create a ticket. The AI may need more context or clearer instructions.",
        new Error("Agent did not create ticket")
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    if (
      !(
        ticketResult.ticketKey &&
        ticketResult.ticketId &&
        ticketResult.ticketUrl
      )
    ) {
      const error = createSlackError(
        "Ticket created but missing required fields (key, id, or url)",
        new Error("Missing ticket fields")
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    printToolUsageSummary(toolUsage);

    return ResultAsync.fromSafePromise(
      Promise.resolve({
        issue: {
          key: ticketResult.ticketKey,
          id: ticketResult.ticketId,
          self: ticketResult.ticketUrl,
        },
        toolUsage,
      })
    );
  });
}
