/**
 * Slack Communication Tools for AI
 * Provides autonomous Slack messaging capabilities
 */

import type { WebClient } from "@slack/web-api";
import { createRespondToSlackTool } from "./slack/respond-to-slack";

/**
 * Create Slack communication tools for the AI
 */
export function createSlackTools(
  slackClient: WebClient,
  channel: string,
  threadTs: string,
  abortSignal?: AbortSignal,
  statusMessageTs?: string
) {
  return {
    respondToSlack: createRespondToSlackTool(
      slackClient,
      channel,
      threadTs,
      abortSignal,
      statusMessageTs
    ),
  };
}
