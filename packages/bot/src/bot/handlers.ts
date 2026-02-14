/**
 * Bot Event Handlers
 * Sets up Slack event handlers
 */

import { CANCEL_AGENT_ACTION_ID } from "@bot/slack/messages";
import { createRateLimiter } from "@ticky-bot/shared/rate-limiter";
import type { BotContext } from "./state";
import { handleTicketRequestWithReactions } from "./workflows/ticket-creation";
import { handleCancelAgent } from "./workflows/ticket-creation-actions";

const APP_MENTION_RATE_LIMIT = {
  threshold: 3,
  ttlSeconds: 300,
} as const;

const appMentionRateLimiter = createRateLimiter({
  threshold: APP_MENTION_RATE_LIMIT.threshold,
  ttl: APP_MENTION_RATE_LIMIT.ttlSeconds,
});

const RATE_LIMIT_MESSAGE =
  "You're sending requests too quickly. Please wait a few minutes before trying again.";

const getAppMentionRateLimitNamespace = (args: {
  readonly team: string | undefined;
  readonly user: string | undefined;
}): string => `${args.team ?? "unknown-team"}:${args.user ?? "unknown-user"}`;

/**
 * Setup Slack event handlers
 */
export function setupHandlers(bot: BotContext): void {
  if (!bot.slack) {
    console.log("⚠️  Slack handlers not registered: Slack app not configured");
    return;
  }

  const slack = bot.slack;

  // Handle app mentions
  slack.event("app_mention", async ({ event, client }) => {
    const rateLimitNamespace = getAppMentionRateLimitNamespace({
      team: event.team,
      user: event.user,
    });
    const isRateLimited = !appMentionRateLimiter.consume(rateLimitNamespace);

    if (isRateLimited) {
      await client.chat.postMessage({
        channel: event.channel,
        text: RATE_LIMIT_MESSAGE,
        thread_ts: event.ts,
      });
      return;
    }

    const result = await handleTicketRequestWithReactions(bot, event, client);
    if (result.isErr()) {
      console.error("Failed to handle ticket request:", result.error);
    }
  });

  // Handle cancel agent button
  slack.action(CANCEL_AGENT_ACTION_ID, async (args) => {
    await handleCancelAgent(bot, args);
  });
}
