/**
 * Poll for User Reply in Slack Thread
 * Waits for a new user message in a thread by polling conversations.replies
 */

import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";

const DEFAULT_POLL_INTERVAL_MS = 4000;
const DEFAULT_TIMEOUT_MS = 300_000; // 5 minutes

interface PollReplyParams {
  readonly client: WebClient;
  readonly channel: string;
  readonly threadTs: string;
  readonly knownMessageCount: number;
  readonly abortSignal?: AbortSignal | undefined;
  readonly pollIntervalMs?: number | undefined;
  readonly timeoutMs?: number | undefined;
}

interface UserReply {
  readonly text: string;
  readonly user: string;
}

/**
 * Resolve the bot's own user ID via auth.test
 */
const resolveBotUserId = (
  client: WebClient
): ResultAsync<string | undefined, AppError> =>
  ResultAsync.fromPromise(client.auth.test(), (error) =>
    createSlackError("Failed to resolve bot user ID via auth.test", error)
  )
    .map((result) =>
      typeof result.user_id === "string" ? result.user_id : undefined
    )
    .orElse(() => ResultAsync.fromSafePromise(Promise.resolve(undefined)));

/**
 * Fetch current thread replies and find the first new user message
 */
const findNewUserMessage = (
  client: WebClient,
  channel: string,
  threadTs: string,
  knownMessageCount: number,
  botUserId: string | undefined
): ResultAsync<UserReply | null, AppError> =>
  ResultAsync.fromPromise(
    client.conversations.replies({ channel, ts: threadTs }),
    (error) =>
      createSlackError(`Failed to fetch thread replies for ${channel}`, error)
  ).map((result) => {
    const messages = result.messages ?? [];

    if (messages.length <= knownMessageCount) {
      return null;
    }

    const newMessages = messages.slice(knownMessageCount);
    const userMessage = newMessages.find(
      (msg) =>
        typeof msg.user === "string" &&
        msg.user.length > 0 &&
        msg.user !== botUserId
    );

    if (!userMessage) {
      return null;
    }

    return {
      text: userMessage.text ?? "",
      user: userMessage.user ?? "",
    };
  });

/**
 * Wait (non-blocking sleep) that respects AbortSignal.
 * Returns true if the wait completed, false if aborted.
 */
const waitWithAbort = (
  ms: number,
  abortSignal?: AbortSignal
): Promise<boolean> =>
  new Promise((resolve) => {
    if (abortSignal?.aborted) {
      resolve(false);
      return;
    }

    const timer = setTimeout(() => {
      resolve(true);
    }, ms);

    const onAbort = (): void => {
      clearTimeout(timer);
      resolve(false);
    };

    abortSignal?.addEventListener("abort", onAbort, { once: true });
  });

/**
 * Check if the polling loop should stop (aborted or timed out).
 */
const shouldStopPolling = (
  abortSignal: AbortSignal | undefined,
  deadline: number
): boolean => (abortSignal?.aborted ?? false) || Date.now() >= deadline;

/**
 * Execute a single poll iteration: check for new message, wait, repeat.
 * Returns the user reply or null if stopped.
 */
const executePollLoop = async (params: {
  readonly client: WebClient;
  readonly channel: string;
  readonly threadTs: string;
  readonly knownMessageCount: number;
  readonly botUserId: string | undefined;
  readonly pollInterval: number;
  readonly deadline: number;
  readonly abortSignal: AbortSignal | undefined;
}): Promise<UserReply | null> => {
  if (shouldStopPolling(params.abortSignal, params.deadline)) {
    return null;
  }

  const result = await findNewUserMessage(
    params.client,
    params.channel,
    params.threadTs,
    params.knownMessageCount,
    params.botUserId
  );

  if (result.isOk() && result.value !== null) {
    return result.value;
  }

  if (result.isErr()) {
    console.error("Error polling for reply:", result.error.message);
  }

  const continued = await waitWithAbort(
    params.pollInterval,
    params.abortSignal
  );

  if (!continued) {
    return null;
  }

  return executePollLoop(params);
};

/**
 * Poll a Slack thread for a new user reply.
 *
 * Calls conversations.replies on an interval, comparing against knownMessageCount
 * to detect new messages. Filters out bot messages. Respects AbortSignal.
 *
 * Returns the first new user message, or null on timeout / abort.
 */
export const pollForReply = (
  params: PollReplyParams
): ResultAsync<UserReply | null, AppError> => {
  const pollInterval = params.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const timeout = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return resolveBotUserId(params.client).andThen((botUserId) =>
    ResultAsync.fromPromise(
      executePollLoop({
        client: params.client,
        channel: params.channel,
        threadTs: params.threadTs,
        knownMessageCount: params.knownMessageCount,
        botUserId,
        pollInterval,
        deadline: Date.now() + timeout,
        abortSignal: params.abortSignal,
      }),
      (error) =>
        createSlackError("Unexpected error while polling for reply", error)
    )
  );
};
