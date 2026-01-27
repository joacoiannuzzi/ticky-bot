/**
 * Slack Reaction Management
 * Handles adding and removing reactions
 */

import { getErrorMessage } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";

/**
 * Add a reaction to a message
 */
export async function addReaction(
  client: WebClient,
  channel: string,
  timestamp: string,
  emoji: string
): Promise<void> {
  const result = await ResultAsync.fromPromise(
    client.reactions.add({
      channel,
      timestamp,
      name: emoji,
    }),
    (error) => new Error(getErrorMessage(error))
  );

  result.mapErr((error) => {
    console.error(`Failed to add reaction: ${error.message}`);
  });
}

/**
 * Remove a reaction from a message
 */
async function removeReaction(
  client: WebClient,
  channel: string,
  timestamp: string,
  emoji: string
): Promise<void> {
  const result = await ResultAsync.fromPromise(
    client.reactions.remove({
      channel,
      timestamp,
      name: emoji,
    }),
    (error) => new Error(getErrorMessage(error))
  );

  result.mapErr((error) => {
    console.error(`Failed to remove reaction: ${error.message}`);
  });
}

const clockEmojis = [
  "clock3",
  "hourglass",
  "clock6",
  "alarm_clock",
  "clock9",
  "timer_clock",
  "clock1",
  "watch",
  "clock12",
  "stopwatch",
  "clock2",
  "mantelpiece_clock",
  "clock4",
  "hourglass_flowing_sand",
  "clock8",
] as const;

const clockEmojiSet = new Set<string>(clockEmojis);

const statusReactionIntervals = new Map<
  string,
  ReturnType<typeof setInterval>
>();
const statusReactionTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
const statusReactionIndex = new Map<string, number>();

const buildReactionKey = (channel: string, timestamp: string): string =>
  `${channel}:${timestamp}`;

const getClockEmoji = (currentIndex: number): (typeof clockEmojis)[number] => {
  const index = currentIndex % clockEmojis.length;
  return clockEmojis[index] ?? "clock3";
};

const removeClockReactions = async (
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> => {
  const reactions = await getReactions(client, channel, timestamp);
  const clockReactions = reactions.filter((emoji) => clockEmojiSet.has(emoji));

  await Promise.all(
    clockReactions.map((emoji) =>
      removeReaction(client, channel, timestamp, emoji)
    )
  );
};

export const startClockReactionInterval = (
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> => {
  const key = buildReactionKey(channel, timestamp);
  if (statusReactionIntervals.has(key) || statusReactionTimeouts.has(key)) {
    return Promise.resolve();
  }

  const tick = async (): Promise<void> => {
    const currentIndex = statusReactionIndex.get(key) ?? 0;
    const nextEmoji = getClockEmoji(currentIndex);
    statusReactionIndex.set(key, currentIndex + 1);
    await addReaction(client, channel, timestamp, nextEmoji);
  };

  const timeoutId = setTimeout(() => {
    tick().catch((error) => {
      console.error("Failed to update clock reaction:", error);
    });

    const intervalId = setInterval(() => {
      tick().catch((error) => {
        console.error("Failed to update clock reaction:", error);
      });
    }, 30_000);

    statusReactionIntervals.set(key, intervalId);
    statusReactionTimeouts.delete(key);
  }, 30_000);

  statusReactionTimeouts.set(key, timeoutId);

  return Promise.resolve();
};

export const stopClockReactionInterval = async (
  client: WebClient,
  channel: string,
  timestamp: string,
  options: {
    removeAll?: boolean;
  } = {
    removeAll: false,
  }
): Promise<void> => {
  const key = buildReactionKey(channel, timestamp);
  const intervalId = statusReactionIntervals.get(key);
  if (intervalId) {
    clearInterval(intervalId);
    statusReactionIntervals.delete(key);
  }

  const timeoutId = statusReactionTimeouts.get(key);
  if (timeoutId) {
    clearTimeout(timeoutId);
    statusReactionTimeouts.delete(key);
  }

  if (!(intervalId || timeoutId)) {
    return;
  }

  statusReactionIndex.delete(key);
  if (options.removeAll ?? false) {
    await removeClockReactions(client, channel, timestamp);
  }
};

/**
 * Get all reactions on a message
 */
async function getReactions(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<readonly string[]> {
  const result = await ResultAsync.fromPromise(
    client.reactions.get({
      channel,
      timestamp,
    }),
    (error) => new Error(getErrorMessage(error))
  );

  return result.match(
    (response) =>
      response.message?.reactions
        ?.map((r) => r.name)
        .filter((name): name is string => name !== undefined) || [],
    (error) => {
      console.error(`Failed to get reactions: ${error.message}`);
      return [];
    }
  );
}

/**
 * Remove all reactions from a message
 */
export async function removeAllReactions(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> {
  const reactions = await getReactions(client, channel, timestamp);
  await Promise.all(
    reactions.map((emoji) => removeReaction(client, channel, timestamp, emoji))
  );
}
