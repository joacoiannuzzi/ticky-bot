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
import {
  type LanguageModel,
  type LanguageModelUsage,
  stepCountIs,
  ToolLoopAgent,
} from "ai";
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

export interface TokenUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  readonly costMicrocents: number;
}

/** Dollars to microcents (1 dollar = 1_000_000 microcents) */
const DOLLARS_TO_MICROCENTS = 1_000_000;

/**
 * Extract the total cost in microcents from step-level usage data.
 * OpenRouter includes `cost` (in dollars) in the raw usage object per step.
 */
function extractCostMicrocents(
  steps: ReadonlyArray<{ readonly usage: LanguageModelUsage }>
): number {
  const totalDollars = steps.reduce((sum, step) => {
    const raw = step.usage.raw;
    if (
      raw !== null &&
      raw !== undefined &&
      typeof raw === "object" &&
      "cost" in raw &&
      typeof raw.cost === "number"
    ) {
      return sum + raw.cost;
    }
    return sum;
  }, 0);

  return Math.round(totalDollars * DOLLARS_TO_MICROCENTS);
}

interface PrefetchedAgentData {
  readonly projectMetadata: string;
}

interface ResolvedSelections {
  readonly project?: { readonly key: string; readonly name: string };
  readonly repo?: { readonly owner: string; readonly repo: string };
}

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
  }) => ResultAsync<Version3Client, AppError>,
  abortSignal?: AbortSignal,
  prefetchedData?: PrefetchedAgentData,
  resolvedSelections?: ResolvedSelections
): ResultAsync<
  {
    issue: JiraIssue | null;
    ticketKeys: readonly string[];
    toolUsage: ToolUsageStats;
    tokenUsage: TokenUsage;
    stepCount: number;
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
    abortSignal,
    hasPrefetchedData: prefetchedData !== undefined,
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

  const systemPrompt = buildSystemPrompt({
    repos,
    availableProjects,
    prefetchedData,
    resolvedProject: resolvedSelections?.project,
    resolvedRepo: resolvedSelections?.repo,
  });
  const userPrompt = buildUserPrompt({
    conversation: context.conversation,
    requestPermalink: context.requestPermalink,
    availableProjects,
    resolvedProject: resolvedSelections?.project,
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
    const costMicrocents = extractCostMicrocents(result.steps);
    const tokenUsage: TokenUsage = {
      promptTokens: result.totalUsage.inputTokens ?? 0,
      completionTokens: result.totalUsage.outputTokens ?? 0,
      totalTokens: result.totalUsage.totalTokens ?? 0,
      costMicrocents,
    };
    const stepCount = result.steps.length;

    console.log(
      `   Token usage: ${tokenUsage.promptTokens} prompt + ${tokenUsage.completionTokens} completion = ${tokenUsage.totalTokens} total`
    );
    console.log(
      `   Cost: $${(costMicrocents / DOLLARS_TO_MICROCENTS).toFixed(6)}`
    );

    if (hasClarificationRequest(result.text)) {
      console.log("   Agent requested clarification from user");
      printToolUsageSummary(toolUsage);
      return ResultAsync.fromSafePromise(
        Promise.resolve({
          issue: null,
          ticketKeys: [],
          toolUsage,
          tokenUsage,
          stepCount,
        })
      );
    }

    const ticketResult = extractTicketResultFromText(result.text);

    if (!ticketResult?.success) {
      printToolUsageSummary(toolUsage);
      return ResultAsync.fromSafePromise(
        Promise.resolve({
          issue: null,
          ticketKeys: [],
          toolUsage,
          tokenUsage,
          stepCount,
          error:
            "Agent did not create a ticket. The AI may need more context or clearer instructions.",
        })
      );
    }

    if (
      !(
        ticketResult.ticketKey &&
        ticketResult.ticketId &&
        ticketResult.ticketUrl
      )
    ) {
      printToolUsageSummary(toolUsage);
      return ResultAsync.fromSafePromise(
        Promise.resolve({
          issue: null,
          ticketKeys: [],
          toolUsage,
          tokenUsage,
          stepCount,
          error: "Ticket created but missing required fields (key, id, or url)",
        })
      );
    }

    printToolUsageSummary(toolUsage);

    return ResultAsync.fromSafePromise(
      Promise.resolve({
        issue: {
          key: ticketResult.ticketKey,
          id: ticketResult.ticketId,
          self: ticketResult.ticketUrl,
        },
        ticketKeys: ticketResult.ticketKeys,
        toolUsage,
        tokenUsage,
        stepCount,
      })
    );
  });
}
