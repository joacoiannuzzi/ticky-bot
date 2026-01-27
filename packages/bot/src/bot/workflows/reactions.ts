/**
 * Reaction Workflow Utilities
 * Handles reaction-based status indicators
 */

import { addReaction, removeAllReactions } from "@bot/slack/reactions";
import type { WebClient } from "@slack/web-api";

/**
 * Show processing indicator
 */
export async function showProcessing(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> {
  await removeAllReactions(client, channel, timestamp);
  await addReaction(client, channel, timestamp, "eyes");
}

/**
 * Show completion indicator
 */
export async function showCompletion(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> {
  await removeAllReactions(client, channel, timestamp);
  await addReaction(client, channel, timestamp, "white_check_mark");
}

/**
 * Show error indicator
 */
export async function showError(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> {
  await removeAllReactions(client, channel, timestamp);
  await addReaction(client, channel, timestamp, "x");
}

/**
 * Show cancelled indicator
 */
export async function showCancelled(
  client: WebClient,
  channel: string,
  timestamp: string
): Promise<void> {
  await removeAllReactions(client, channel, timestamp);
  await addReaction(client, channel, timestamp, "no_entry_sign");
}
