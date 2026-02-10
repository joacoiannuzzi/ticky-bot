/**
 * Slack Reaction Management
 * Handles adding and removing reactions
 */

import type { ReactionTracker } from "@bot/bot/state/runtime.mutable";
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

const loadingEmojis = ["zap", "fire", "rocket", "sparkles"] as const;

const buildReactionKey = (channel: string, timestamp: string): string =>
  `${channel}:${timestamp}`;

const removeLoadingReactionsExceptFirst = async (
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> => {
  const emojisToRemove = loadingEmojis.slice(1);
  await Promise.all(
    emojisToRemove.map((emoji) =>
      removeReaction(client, channel, timestamp, emoji)
    )
  );
};

const removeAllLoadingReactions = async (
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> => {
  await Promise.all(
    loadingEmojis.map((emoji) =>
      removeReaction(client, channel, timestamp, emoji)
    )
  );
};

export const startClockReactionInterval = (
  tracker: ReactionTracker,
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> => {
  const key = buildReactionKey(channel, timestamp);
  if (tracker.hasReaction(key)) {
    return Promise.resolve();
  }

  const tick = async (): Promise<void> => {
    const currentIndex = tracker.getIndex(key) ?? -1;
    const nextIndex = currentIndex + 1;

    if (nextIndex >= loadingEmojis.length) {
      // We've reached 4 emojis, reset to just the first one
      await removeLoadingReactionsExceptFirst(client, channel, timestamp);
      tracker.setIndex(key, 0);
    } else {
      // Add the next emoji
      const nextEmoji = loadingEmojis[nextIndex];
      if (nextEmoji !== undefined) {
        await addReaction(client, channel, timestamp, nextEmoji);
        tracker.setIndex(key, nextIndex);
      }
    }
  };

  // Wait the same interval before showing the first emoji
  const timeoutId = globalThis.setTimeout(() => {
    tick().catch((error) => {
      console.error("Failed to add initial loading reaction:", error);
    });

    const intervalId = setInterval(() => {
      tick().catch((error) => {
        console.error("Failed to update loading reaction:", error);
      });
    }, 30_000);

    tracker.setInterval(key, intervalId);
  }, 30_000);

  tracker.setTimeout(key, timeoutId);

  return Promise.resolve();
};

export const stopClockReactionInterval = async (
  tracker: ReactionTracker,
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
  const intervalId = tracker.getInterval(key);
  if (intervalId) {
    clearInterval(intervalId);
    tracker.deleteInterval(key);
  }

  const timeoutId = tracker.getTimeout(key);
  if (timeoutId) {
    clearTimeout(timeoutId);
    tracker.deleteTimeout(key);
  }

  if (!(intervalId || timeoutId)) {
    return;
  }

  tracker.deleteIndex(key);
  if (options.removeAll ?? false) {
    await removeAllLoadingReactions(client, channel, timestamp);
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
