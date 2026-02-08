import type { ReactionTracker } from "@bot/bot/state/runtime.mutable";
import {
  deleteStatusMessage,
  postStatusMessage,
  updateStatusMessage,
} from "@bot/slack/messages";
import {
  startClockReactionInterval,
  stopClockReactionInterval,
} from "@bot/slack/reactions";
import type { AppMentionEvent, WebClient } from "@slack/web-api";

export const clearStatusMessage = async (
  tracker: ReactionTracker,
  client: WebClient,
  channel: string,
  messageTs?: string
): Promise<void> => {
  if (!messageTs) {
    return;
  }

  await stopClockReactionInterval(tracker, client, channel, messageTs);
  const deleteResult = await deleteStatusMessage(client, channel, messageTs);
  if (deleteResult.isErr()) {
    console.error("Failed to delete status message:", deleteResult.error);
  }
};

export const createStatusUpdater = async (params: {
  tracker: ReactionTracker;
  client: WebClient;
  event: AppMentionEvent;
}): Promise<{
  statusMessageTs: string | undefined;
  updateStatus: (text: string) => Promise<void>;
}> => {
  const statusMessageResult = await postStatusMessage(
    params.client,
    params.event.channel,
    params.event.ts,
    ":hourglass_flowing_sand: Reading Slack thread context...",
    { showCancelButton: true }
  );

  if (statusMessageResult.isErr()) {
    console.error("Failed to post status message:", statusMessageResult.error);
  }

  const statusMessageTs = statusMessageResult.isOk()
    ? statusMessageResult.value
    : undefined;

  if (statusMessageTs) {
    await startClockReactionInterval(
      params.tracker,
      params.client,
      params.event.channel,
      statusMessageTs
    );
  }

  const updateStatus = async (text: string): Promise<void> => {
    if (!statusMessageTs) {
      return;
    }

    const updateResult = await updateStatusMessage(
      params.client,
      params.event.channel,
      statusMessageTs,
      text,
      { showCancelButton: true, threadTs: params.event.ts }
    );

    if (updateResult.isErr()) {
      console.error("Failed to update status message:", updateResult.error);
    }
  };

  return { statusMessageTs, updateStatus };
};
