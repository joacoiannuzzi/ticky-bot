/**
 * Respond to Slack Tool
 * Sends messages to Slack for clarification and waits for user reply
 */

import { postMessage, updateStatusMessage } from "@bot/slack/messages";
import { pollForReply } from "@bot/slack/poll-reply";
import type { WebClient } from "@slack/web-api";
import { asSchema, tool } from "ai";
import { z } from "zod";

const respondSchema = z.object({
  message: z
    .string()
    .describe(
      "Message to send to the user asking for clarification or more details"
    ),
});

/**
 * Count the current number of messages in the thread
 */
const getThreadMessageCount = async (
  client: WebClient,
  channel: string,
  threadTs: string
): Promise<number> => {
  const result = await client.conversations.replies({
    channel,
    ts: threadTs,
  });
  return (result.messages ?? []).length;
};

const updateWaitingStatus = async (params: {
  readonly slackClient: WebClient;
  readonly channel: string;
  readonly threadTs: string;
  readonly statusMessageTs?: string | undefined;
}): Promise<void> => {
  if (!params.statusMessageTs) {
    return;
  }

  const updateResult = await updateStatusMessage(
    params.slackClient,
    params.channel,
    params.statusMessageTs,
    ":speech_balloon: Waiting for your reply...",
    { showCancelButton: true, threadTs: params.threadTs }
  );

  if (updateResult.isErr()) {
    console.error("Failed to update status message:", updateResult.error);
  }
};

export function createRespondToSlackTool(
  slackClient: WebClient,
  channel: string,
  threadTs: string,
  abortSignal?: AbortSignal,
  statusMessageTs?: string
) {
  return tool({
    description:
      "Ask the user for missing information in Slack and wait for their reply. The tool posts your message and blocks until the user responds (up to 5 minutes). Rules: combine related questions into one message with labeled sections and numbered options, never include analysis or conclusions — just the questions. Use this BEFORE exploring repositories or creating tickets when key information is missing.",
    inputSchema: asSchema(respondSchema),
    execute: async ({ message }: z.infer<typeof respondSchema>) => {
      console.log("\n💬 [respondToSlack] Asking user for clarification...");
      console.log(`   Message: ${message}`);

      // Snapshot current message count before posting
      const knownMessageCount = await getThreadMessageCount(
        slackClient,
        channel,
        threadTs
      );

      const postResult = await postMessage(slackClient, channel, message, {
        threadTs,
      });

      if (postResult.isErr()) {
        const errorMsg = postResult.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false as const,
          error: errorMsg,
        };
      }

      console.log("   ✅ Message sent to Slack, waiting for reply...");

      await updateWaitingStatus({
        slackClient,
        channel,
        threadTs,
        statusMessageTs,
      });

      // Account for the message we just posted (+1)
      const messageCountAfterPost = knownMessageCount + 1;

      const replyResult = await pollForReply({
        client: slackClient,
        channel,
        threadTs,
        knownMessageCount: messageCountAfterPost,
        abortSignal,
      });

      if (replyResult.isErr()) {
        console.log(
          `   ❌ ERROR polling for reply: ${replyResult.error.message}`
        );
        return {
          success: false as const,
          error: replyResult.error.message,
        };
      }

      const reply = replyResult.value;

      if (!reply) {
        console.log("   ⏰ Timed out waiting for user reply");
        return {
          success: true as const,
          timedOut: true as const,
          message:
            "User did not reply within 5 minutes. Stop and do not create a ticket.",
        };
      }

      console.log(`   ✅ Received reply from user: ${reply.text}`);
      return {
        success: true as const,
        userReply: reply.text,
        user: reply.user,
      };
    },
  });
}
