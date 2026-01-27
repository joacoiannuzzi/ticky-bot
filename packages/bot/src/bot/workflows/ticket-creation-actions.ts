import { updateStatusMessage } from "@bot/slack/messages";
import { stopClockReactionInterval } from "@bot/slack/reactions";
import type { WebClient } from "@slack/web-api";
import { cancelAgent } from "../agent-tracker";
import type { BotState } from "../state";

interface CancelActionArgs {
  ack: () => Promise<void>;
  body: unknown;
  client: WebClient;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getActionValue = (body: unknown): string | undefined => {
  if (!isObject(body)) {
    return undefined;
  }
  const actions = body.actions;
  if (!Array.isArray(actions) || actions.length === 0) {
    return undefined;
  }
  const firstAction: unknown = actions[0];
  if (!isObject(firstAction)) {
    return undefined;
  }
  return typeof firstAction.value === "string" ? firstAction.value : undefined;
};

const getChannelId = (body: unknown): string | undefined => {
  if (!isObject(body)) {
    return undefined;
  }
  const channel = body.channel;
  if (!isObject(channel)) {
    return undefined;
  }
  return typeof channel.id === "string" ? channel.id : undefined;
};

const getActionTeamId = (body: unknown): string | undefined => {
  if (!isObject(body)) {
    return undefined;
  }
  const team = body.team;
  if (!isObject(team)) {
    return undefined;
  }
  return typeof team.id === "string" ? team.id : undefined;
};

const getMessageTs = (body: unknown): string | undefined => {
  if (!isObject(body)) {
    return undefined;
  }
  const message = body.message;
  if (!isObject(message)) {
    return undefined;
  }
  return typeof message.ts === "string" ? message.ts : undefined;
};

export const handleCancelAgent = async (
  bot: BotState,
  args: CancelActionArgs
): Promise<void> => {
  const { ack, body, client } = args;
  await ack();

  const threadTs = getActionValue(body);
  if (!threadTs) {
    console.error("Cancel action missing thread timestamp");
    return;
  }

  const channel = getChannelId(body);
  if (!channel) {
    console.error("Cancel action missing channel id");
    return;
  }

  const teamId = getActionTeamId(body);
  if (!teamId) {
    console.error("Cancel action missing team id");
    return;
  }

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

  const wasCancelled = cancelAgent(threadTs);

  if (wasCancelled) {
    console.log(`🛑 Agent cancelled for thread ${threadTs}`);
  } else {
    console.log(`No running agent found for thread ${threadTs}`);
  }

  const messageTs = getMessageTs(body);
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

  await stopClockReactionInterval(client, channel, messageTs, {
    removeAll: true,
  });
};
