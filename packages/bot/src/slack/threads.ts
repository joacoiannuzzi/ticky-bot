/**
 * Slack Thread Management
 * Handles thread context fetching
 */

import type { SlackMessage, SlackThread } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createSlackError, getErrorMessage } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";

/**
 * Get user display name from Slack
 */
function getUserName(
  client: WebClient,
  userId: string
): ResultAsync<string | undefined, never> {
  return ResultAsync.fromPromise(client.users.info({ user: userId }), (error) =>
    createSlackError(`Failed to fetch user name for ${userId}`, error)
  )
    .map(
      (result) =>
        result.user?.profile?.display_name ||
        result.user?.profile?.real_name ||
        result.user?.name
    )
    .orElse((error) => {
      console.error(
        `Failed to fetch user name for ${userId}: ${getErrorMessage(error)}`
      );
      return ResultAsync.fromSafePromise(Promise.resolve(undefined));
    });
}

function getMessagePermalink(
  client: WebClient,
  params: { channel: string; messageTs: string }
): ResultAsync<string | undefined, never> {
  return ResultAsync.fromPromise(
    client.chat.getPermalink({
      channel: params.channel,
      message_ts: params.messageTs,
    }),
    (error) =>
      createSlackError(
        `Failed to fetch message permalink for ${params.channel}`,
        error
      )
  )
    .map((result) => result.permalink)
    .orElse((error) => {
      console.error(
        `Failed to fetch message permalink for ${params.channel}: ${getErrorMessage(error)}`
      );
      return ResultAsync.fromSafePromise(Promise.resolve(undefined));
    });
}

/**
 * Get full thread context including all messages with user names
 */
export function getThreadContext(
  client: WebClient,
  event: { channel: string; ts: string; thread_ts?: string }
): ResultAsync<SlackThread, AppError> {
  return ResultAsync.fromPromise(
    client.conversations.replies({
      channel: event.channel,
      ts: event.thread_ts || event.ts,
    }),
    (error) =>
      createSlackError(
        `Failed to fetch thread context for ${event.channel}`,
        error
      )
  ).andThen((replies) => {
    // Fetch user names for all unique users in the thread
    const userIds = new Set(
      (replies.messages || [])
        .map((msg) => msg.user)
        .filter((user): user is string => Boolean(user))
    );

    const userNamePromises = Array.from(userIds).map((userId) =>
      getUserName(client, userId).map((userName) => ({ userId, userName }))
    );

    return ResultAsync.combine(userNamePromises).andThen((userNameResults) =>
      getMessagePermalink(client, {
        channel: event.channel,
        messageTs: event.ts,
      }).map((permalink) => {
        const userNameEntries = userNameResults
          .filter(
            (result): result is { userId: string; userName: string } =>
              result.userName !== undefined
          )
          .map((result): [string, string] => [result.userId, result.userName]);

        const userNameMap = new Map<string, string>(userNameEntries);

        const messages: SlackMessage[] = (replies.messages || []).map(
          (msg) => ({
            type: msg.type || "message",
            user: msg.user || "",
            userName: msg.user ? userNameMap.get(msg.user) : undefined,
            text: msg.text || "",
            ts: msg.ts || "",
            ...(msg.thread_ts !== undefined && { thread_ts: msg.thread_ts }),
          })
        );

        return {
          messages,
          channel: event.channel,
          threadTs: event.thread_ts || event.ts,
          requestPermalink: permalink,
        };
      })
    );
  });
}
