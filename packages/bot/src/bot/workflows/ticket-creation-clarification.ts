/**
 * Ticket Creation Clarification
 * Pre-resolves ambiguous project/repo selection via Slack without LLM.
 * Posts numbered options to the thread and polls for the user's reply.
 */

import { postMessage } from "@bot/slack/messages";
import { pollForReply } from "@bot/slack/poll-reply";
import type { SlackThread } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { err, ResultAsync } from "neverthrow";

// ── Types ────────────────────────────────────────────────────────────────────

interface ProjectInfo {
  readonly key: string;
  readonly name: string;
  readonly description?: string;
}

interface RepoInfo {
  readonly owner: string;
  readonly repo: string;
}

export interface ResolvedContext {
  readonly project: ProjectInfo;
  readonly repo: RepoInfo;
}

interface ClarificationParams {
  readonly client: WebClient;
  readonly channel: string;
  readonly threadTs: string;
  readonly thread: SlackThread;
  readonly projects: readonly ProjectInfo[];
  readonly repos: readonly RepoInfo[];
  readonly abortSignal?: AbortSignal | undefined;
  readonly updateStatus?: (text: string) => Promise<void>;
}

// ── Detection helpers ────────────────────────────────────────────────────────

/**
 * Scan the thread text for an exact Jira project key match.
 * Returns the matching project if the user explicitly mentioned it.
 */
const detectExplicitProjectKey = (
  threadText: string,
  projects: readonly ProjectInfo[]
): ProjectInfo | undefined => {
  const upper = threadText.toUpperCase();
  return projects.find((project) => {
    const key = project.key.toUpperCase();
    // Match the key as a standalone word (not part of another word)
    const pattern = new RegExp(`\\b${key}\\b`);
    return pattern.test(upper);
  });
};

/**
 * Scan the thread text for an exact repository name match.
 * Returns the matching repo if the user explicitly mentioned it.
 */
const detectExplicitRepoName = (
  threadText: string,
  repos: readonly RepoInfo[]
): RepoInfo | undefined => {
  const lower = threadText.toLowerCase();
  return repos.find((repo) => {
    const repoLower = repo.repo.toLowerCase();
    const fullName = `${repo.owner}/${repo.repo}`.toLowerCase();
    return lower.includes(fullName) || lower.includes(repoLower);
  });
};

// ── Message building ─────────────────────────────────────────────────────────

const buildProjectSection = (projects: readonly ProjectInfo[]): string => {
  const lines = projects.map(
    (p, i) =>
      `${i + 1}. *${p.key}* - ${p.name}${p.description ? ` (${p.description})` : ""}`
  );
  return `*Project:*\n${lines.join("\n")}`;
};

const buildRepoSection = (
  repos: readonly RepoInfo[],
  offset: number
): string => {
  const lines = repos.map((r, i) => `${offset + i + 1}. ${r.owner}/${r.repo}`);
  return `*Repository:*\n${lines.join("\n")}`;
};

/**
 * Build a clarification message combining project and/or repo options.
 */
const buildClarificationMessage = (
  needsProject: boolean,
  needsRepo: boolean,
  projects: readonly ProjectInfo[],
  repos: readonly RepoInfo[]
): string => {
  const projectSection = needsProject ? [buildProjectSection(projects)] : [];

  const repoSection = needsRepo
    ? [buildRepoSection(repos, needsProject ? projects.length : 0)]
    : [];

  return [...projectSection, ...repoSection].join("\n\n");
};

// ── Reply parsing ────────────────────────────────────────────────────────────

/**
 * Parse the user's reply to select a project from the numbered list.
 * Accepts a number (1-based) or an exact project key.
 */
const parseProjectSelection = (
  reply: string,
  projects: readonly ProjectInfo[]
): ProjectInfo | undefined => {
  const trimmed = reply.trim();

  // Try matching by number
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isNaN(num) && num >= 1 && num <= projects.length) {
    return projects[num - 1];
  }

  // Try matching by project key (case-insensitive)
  const upper = trimmed.toUpperCase();
  return projects.find((p) => p.key.toUpperCase() === upper);
};

/**
 * Parse the user's reply to select a repo from the numbered list.
 * Accepts a number (1-based, offset-adjusted) or an exact repo name.
 */
const parseRepoSelection = (
  reply: string,
  repos: readonly RepoInfo[],
  numberOffset: number
): RepoInfo | undefined => {
  const trimmed = reply.trim();

  // Try matching by number (offset-adjusted)
  const num = Number.parseInt(trimmed, 10);
  const adjustedIndex = num - numberOffset - 1;
  if (
    !Number.isNaN(num) &&
    adjustedIndex >= 0 &&
    adjustedIndex < repos.length
  ) {
    return repos[adjustedIndex];
  }

  // Try matching by repo name (case-insensitive)
  const lower = trimmed.toLowerCase();
  return repos.find(
    (r) =>
      r.repo.toLowerCase() === lower ||
      `${r.owner}/${r.repo}`.toLowerCase() === lower
  );
};

// ── Thread text extraction ───────────────────────────────────────────────────

const extractThreadText = (thread: SlackThread): string =>
  thread.messages.map((msg) => msg.text).join(" ");

// ── Orchestrator ─────────────────────────────────────────────────────────────

const getThreadMessageCount = (
  client: WebClient,
  channel: string,
  threadTs: string
): ResultAsync<number, AppError> =>
  ResultAsync.fromPromise(
    client.conversations.replies({ channel, ts: threadTs }),
    (error) =>
      createSlackError(`Failed to fetch thread replies for ${channel}`, error)
  ).map((result) => (result.messages ?? []).length);

const askAndPollForReply = (
  client: WebClient,
  channel: string,
  threadTs: string,
  message: string,
  abortSignal?: AbortSignal
): ResultAsync<string | null, AppError> =>
  getThreadMessageCount(client, channel, threadTs).andThen(
    (knownMessageCount) =>
      postMessage(client, channel, message, { threadTs }).andThen(() =>
        pollForReply({
          client,
          channel,
          threadTs,
          knownMessageCount: knownMessageCount + 1,
          abortSignal,
        }).map((reply) => (reply ? reply.text : null))
      )
  );

/**
 * Pre-resolve project and repo selection before the agent runs.
 *
 * - If only 1 project and 1 repo: return immediately, no Slack interaction.
 * - If the user explicitly mentioned a project key or repo name: auto-select it.
 * - Otherwise: post numbered options to Slack and poll for the user's reply.
 *
 * Returns null if the user doesn't reply within the timeout.
 */
export const resolveProjectAndRepo = (
  params: ClarificationParams
): ResultAsync<ResolvedContext | null, AppError> => {
  const { client, channel, threadTs, thread, projects, repos, abortSignal } =
    params;

  const threadText = extractThreadText(thread);

  // Auto-detect explicit mentions
  const detectedProject =
    projects.length === 1
      ? projects[0]
      : detectExplicitProjectKey(threadText, projects);

  const detectedRepo =
    repos.length === 1 ? repos[0] : detectExplicitRepoName(threadText, repos);

  // If both are resolved, skip Slack interaction entirely
  if (detectedProject && detectedRepo) {
    console.log(
      `   ✅ Auto-resolved: project=${detectedProject.key}, repo=${detectedRepo.owner}/${detectedRepo.repo}`
    );
    return ResultAsync.fromSafePromise(
      Promise.resolve({ project: detectedProject, repo: detectedRepo })
    );
  }

  const needsProject = !detectedProject && projects.length > 1;
  const needsRepo = !detectedRepo && repos.length > 1;

  // Edge case: no options to ask about (shouldn't happen but be safe)
  if (!(needsProject || needsRepo)) {
    const project = detectedProject ?? projects[0];
    const repo = detectedRepo ?? repos[0];
    if (project && repo) {
      return ResultAsync.fromSafePromise(Promise.resolve({ project, repo }));
    }
    return ResultAsync.fromSafePromise(
      Promise.resolve(err(createSlackError("No projects or repos available")))
    ).andThen((r) => r);
  }

  const message = buildClarificationMessage(
    needsProject,
    needsRepo,
    projects,
    repos
  );

  console.log("   💬 Asking user for clarification (pre-agent)...");

  const updateStatusPromise = params.updateStatus
    ? ResultAsync.fromSafePromise(
        params.updateStatus(":speech_balloon: Waiting for your reply...")
      )
    : ResultAsync.fromSafePromise(Promise.resolve(undefined));

  return updateStatusPromise.andThen(() =>
    askAndPollForReply(client, channel, threadTs, message, abortSignal).andThen(
      (replyText) => {
        if (replyText === null) {
          console.log("   ⏰ User did not reply to clarification");
          return ResultAsync.fromSafePromise(Promise.resolve(null));
        }

        console.log(`   ✅ User replied: "${replyText}"`);

        const project = needsProject
          ? parseProjectSelection(replyText, projects)
          : (detectedProject ?? projects[0]);

        const repo = needsRepo
          ? parseRepoSelection(
              replyText,
              repos,
              needsProject ? projects.length : 0
            )
          : (detectedRepo ?? repos[0]);

        if (!(project && repo)) {
          console.log("   ⚠️  Could not parse selection, falling back to agent");
          return ResultAsync.fromSafePromise(Promise.resolve(null));
        }

        console.log(
          `   ✅ Resolved: project=${project.key}, repo=${repo.owner}/${repo.repo}`
        );
        return ResultAsync.fromSafePromise(Promise.resolve({ project, repo }));
      }
    )
  );
};
