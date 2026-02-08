import { updateStatusMessage } from "@bot/slack/messages";
import { stopClockReactionInterval } from "@bot/slack/reactions";
import type { WebClient } from "@slack/web-api";
import { z } from "zod";
import type { BotContext } from "../state";

interface CancelActionArgs {
  ack: () => Promise<void>;
  body: unknown;
  client: WebClient;
}

// Zod schema for Slack action body
const slackActionBodySchema = z.object({
  actions: z
    .array(
      z.object({
        value: z.string().optional(),
      })
    )
    .min(1),
  channel: z.object({
    id: z.string(),
  }),
  team: z.object({
    id: z.string(),
  }),
  message: z
    .object({
      ts: z.string(),
    })
    .optional(),
});

type SlackActionBody = z.infer<typeof slackActionBodySchema>;

const parseActionBody = (body: unknown): SlackActionBody | null => {
  const result = slackActionBodySchema.safeParse(body);
  return result.success ? result.data : null;
};

export const handleCancelAgent = async (
  bot: BotContext,
  args: CancelActionArgs
): Promise<void> => {
  const { ack, body, client } = args;
  await ack();

  const parsed = parseActionBody(body);
  if (!parsed) {
    console.error("Cancel action has invalid body structure");
    return;
  }

  const threadTs = parsed.actions[0]?.value;
  if (!threadTs) {
    console.error("Cancel action missing thread timestamp");
    return;
  }

  const channel = parsed.channel.id;
  const teamId = parsed.team.id;

  const org = await bot.db.getOrganizationBySlackTeam(teamId);

  // If workspace is linked, check and track cancellation in database
  if (org) {
    const alreadyCancelled = await bot.db.isAgentCancelled(
      org.id,
      threadTs,
      channel
    );
    if (alreadyCancelled) {
      console.log(`Agent already cancelled for thread ${threadTs}`);
      return;
    }

    await bot.db.markAgentCancelled(org.id, threadTs, channel);
  }

  const wasCancelled = bot.runtime.cancelAgent(threadTs);

  if (wasCancelled) {
    console.log(`🛑 Agent cancelled for thread ${threadTs}`);
  } else {
    console.log(`No running agent found for thread ${threadTs}`);
  }

  const messageTs = parsed.message?.ts;
  if (!messageTs) {
    return;
  }

  const updateResult = await updateStatusMessage(
    client,
    channel,
    messageTs,
    "🛑 Cancelled"
  );
  if (updateResult.isErr()) {
    console.error("Failed to update cancelled status:", updateResult.error);
  }

  await stopClockReactionInterval(
    bot.runtime.reactions,
    client,
    channel,
    messageTs,
    {
      removeAll: true,
    }
  );
};
