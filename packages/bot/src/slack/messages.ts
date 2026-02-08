/**
 * Slack Message Management
 * Handles posting messages and formatted content
 */

import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { Block, KnownBlock } from "@slack/types";
import type { WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";

export const CANCEL_AGENT_ACTION_ID = "cancel_agent_action";

/**
 * Build status message blocks with optional cancel button
 */
function buildStatusBlocks(
  text: string,
  options: { showCancelButton?: boolean; threadTs?: string } = {}
): KnownBlock[] {
  const baseBlocks: KnownBlock[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text,
      },
    },
  ];

  const cancelBlocks: KnownBlock[] =
    options.showCancelButton && options.threadTs
      ? [
          {
            type: "actions",
            elements: [
              {
                type: "button",
                text: {
                  type: "plain_text",
                  text: "Cancel",
                  emoji: true,
                },
                style: "danger",
                action_id: CANCEL_AGENT_ACTION_ID,
                value: options.threadTs,
              },
            ],
          },
        ]
      : [];

  return baseBlocks.concat(cancelBlocks);
}

/**
 * Post a message to a channel/thread
 */
export function postMessage(
  client: WebClient,
  channel: string,
  text: string,
  options: {
    threadTs?: string;
    blocks?: (KnownBlock | Block)[];
  } = {}
): ResultAsync<void, AppError> {
  return ResultAsync.fromPromise(
    client.chat.postMessage({
      channel,
      text,
      ...(options.threadTs !== undefined && { thread_ts: options.threadTs }),
      ...(options.blocks !== undefined && { blocks: options.blocks }),
    }),
    (error) => createSlackError(`Failed to post message to ${channel}`, error)
  ).map(() => undefined);
}

/**
 * Post a status message and return its timestamp
 */
export function postStatusMessage(
  client: WebClient,
  channel: string,
  threadTs: string,
  text: string,
  options: {
    blocks?: (KnownBlock | Block)[];
    showCancelButton?: boolean;
  } = {}
): ResultAsync<string, AppError> {
  const blocks =
    options.blocks ??
    (options.showCancelButton
      ? buildStatusBlocks(text, { showCancelButton: true, threadTs })
      : undefined);

  return ResultAsync.fromPromise(
    client.chat.postMessage({
      channel,
      text,
      thread_ts: threadTs,
      ...(blocks !== undefined && { blocks }),
    }),
    (error) =>
      createSlackError(`Failed to post status message to ${channel}`, error)
  ).andThen((response) => {
    const timestamp = typeof response.ts === "string" ? response.ts : null;
    if (!timestamp) {
      const error = createSlackError(
        `Slack response missing message timestamp for ${channel}`
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    return ResultAsync.fromSafePromise(Promise.resolve(timestamp));
  });
}

/**
 * Update a status message by timestamp
 */
export function updateStatusMessage(
  client: WebClient,
  channel: string,
  messageTs: string,
  text: string,
  options: {
    blocks?: (KnownBlock | Block)[];
    showCancelButton?: boolean;
    threadTs?: string;
  } = {}
): ResultAsync<void, AppError> {
  const blocks =
    options.blocks ??
    (options.showCancelButton !== undefined
      ? buildStatusBlocks(text, {
          showCancelButton: options.showCancelButton,
          ...(options.threadTs ? { threadTs: options.threadTs } : {}),
        })
      : undefined);

  return ResultAsync.fromPromise(
    client.chat.update({
      channel,
      ts: messageTs,
      text,
      ...(blocks !== undefined && { blocks }),
    }),
    (error) =>
      createSlackError(`Failed to update status message in ${channel}`, error)
  ).map(() => undefined);
}

/**
 * Delete a status message by timestamp
 */
export function deleteStatusMessage(
  client: WebClient,
  channel: string,
  messageTs: string
): ResultAsync<void, AppError> {
  return ResultAsync.fromPromise(
    client.chat.delete({
      channel,
      ts: messageTs,
    }),
    (error) =>
      createSlackError(`Failed to delete status message in ${channel}`, error)
  ).map(() => undefined);
}

/**
 * Post an error message
 */
export function postError(
  client: WebClient,
  channel: string,
  threadTs: string,
  error: Error
): ResultAsync<void, AppError> {
  return postMessage(client, channel, `❌ Error: ${error.message}`, {
    threadTs,
  });
}

/**
 * Post a success message with Jira ticket details
 */
export function postTicketCreated(
  client: WebClient,
  channel: string,
  threadTs: string,
  ticketKey: string,
  ticketTitle: string,
  ticketUrl: string,
  ticketType: string,
  ticketPriority: string
): ResultAsync<void, AppError> {
  return postMessage(client, channel, `✅ Created ticket: ${ticketKey}`, {
    threadTs,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Ticket Created!*\n<${ticketUrl}|${ticketKey}: ${ticketTitle}>`,
        },
      },
      {
        type: "section",
        fields: [
          {
            type: "mrkdwn",
            text: `*Type:*\n${ticketType}`,
          },
          {
            type: "mrkdwn",
            text: `*Priority:*\n${ticketPriority}`,
          },
        ],
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: "🤖 Generated by Ticky Bot",
          },
        ],
      },
    ],
  });
}
