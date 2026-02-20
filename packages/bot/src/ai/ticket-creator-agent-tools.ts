import type { AppError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import type { WebClient } from "@slack/web-api";
import type { Version3Client } from "jira.js";
import type { ResultAsync } from "neverthrow";
import { createGitHubTools } from "./tools/github";
import { createJiraTools } from "./tools/jira";
import { createSlackTools } from "./tools/slack";

type GitHubTools = ReturnType<typeof createGitHubTools>;
type JiraTools = ReturnType<typeof createJiraTools>;
type SlackTools = ReturnType<typeof createSlackTools>;

type AgentTools = GitHubTools & JiraTools & SlackTools;

/**
 * Subset of tools when prefetched data is provided.
 * Excludes getProjectMetadata since that data is already injected into the prompt.
 * listRepositoryFiles is kept — letting the agent discover the file tree on demand
 * avoids the over-exploration that occurs when the full tree is in the prompt.
 */
type PrefetchedAgentTools = Omit<AgentTools, "getProjectMetadata">;

export const createAgentTools = (params: {
  octokit: Octokit;
  jiraClient: Version3Client;
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>;
  repos: Array<{ owner: string; repo: string }>;
  slackClient: WebClient;
  channel: string;
  threadTs: string;
  jiraSiteUrl?: string | undefined;
  getJiraClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>;
  statusMessageTs?: string | undefined;
  minimumFilesRead: number;
  getFilesReadCount: () => number;
  onFilesRead: (count: number) => void;
  abortSignal?: AbortSignal | undefined;
  hasPrefetchedData?: boolean | undefined;
}): AgentTools | PrefetchedAgentTools => {
  const githubTools = createGitHubTools(params.octokit, params.repos, {
    onFilesRead: params.onFilesRead,
  });
  const jiraTools = createJiraTools(
    params.jiraClient,
    params.availableProjects,
    params.slackClient,
    params.channel,
    params.threadTs,
    params.jiraSiteUrl,
    params.getJiraClient,
    {
      minimumFilesRead: params.minimumFilesRead,
      getFilesReadCount: params.getFilesReadCount,
      ...(params.statusMessageTs
        ? { statusMessageTs: params.statusMessageTs }
        : {}),
    }
  );
  const slackTools = createSlackTools(
    params.slackClient,
    params.channel,
    params.threadTs,
    params.abortSignal,
    params.statusMessageTs
  );

  // When prefetched data is available, exclude getProjectMetadata since
  // that data is already injected into the prompt. This saves 1 LLM step
  // and reduces per-step tool schema overhead.
  if (params.hasPrefetchedData) {
    const { getProjectMetadata: _getMeta, ...remainingJira } = jiraTools;

    console.log(
      "   🔧 Excluding getProjectMetadata from agent tools (pre-fetched)"
    );

    return {
      ...githubTools,
      ...remainingJira,
      ...slackTools,
    };
  }

  return {
    ...githubTools,
    ...jiraTools,
    ...slackTools,
  };
};
