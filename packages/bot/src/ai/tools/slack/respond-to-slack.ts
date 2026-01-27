/**
 * Respond to Slack Tool
 * Sends messages to Slack for clarification
 */

import { postMessage } from "@bot/slack/messages";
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

export function createRespondToSlackTool(
  slackClient: WebClient,
  channel: string,
  threadTs: string
) {
  return tool({
    description:
      "Respond to the user in Slack when the request is unclear or lacks sufficient context to create a ticket. Use this to ask for clarification, more details, or specific information needed to create a meaningful ticket.",
    inputSchema: asSchema(respondSchema),
    execute: async ({ message }: z.infer<typeof respondSchema>) => {
      console.log("\n💬 [respondToSlack] Asking user for clarification...");
      console.log(`   Message: ${message}`);

      const result = await postMessage(slackClient, channel, message, {
        threadTs,
      });

      if (result.isErr()) {
        const errorMsg = result.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
        };
      }

      console.log("   ✅ Message sent to Slack");
      return {
        success: true,
        message: "Clarification request sent to user",
      };
    },
  });
}
