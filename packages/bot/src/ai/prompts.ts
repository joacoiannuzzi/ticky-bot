/**
 * AI Prompts
 * Centralized prompt templates for AI interactions
 */

import type { SlackMessage, SlackThread } from "@bot/types";

/**
 * Format a Slack message with user name and ID
 */
function formatSlackMessage(msg: SlackMessage, index: number): string {
  const userDisplay = msg.userName ? `${msg.userName} (${msg.user})` : msg.user;
  return `[${index + 1}] ${userDisplay}: ${msg.text}`;
}

/**
 * Format all messages in a thread
 */
export function formatThreadMessages(thread: SlackThread): string {
  return thread.messages.map((msg, i) => formatSlackMessage(msg, i)).join("\n");
}
