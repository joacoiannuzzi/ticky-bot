import { getErrorMessage } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { ResultAsync } from "neverthrow";

const TRACEABILITY_HEADER = "## Traceability";
const BOT_CREDIT = "Created by Ticky Bot";

export const getSlackMessagePermalink = async (params: {
  slackClient: WebClient;
  channel: string;
  messageTs: string;
}): Promise<string | undefined> => {
  const result = await ResultAsync.fromPromise(
    params.slackClient.chat.getPermalink({
      channel: params.channel,
      message_ts: params.messageTs,
    }),
    (error) => error
  );

  if (result.isErr()) {
    console.log(
      `   ⚠️  Warning: Failed to fetch Slack permalink: ${getErrorMessage(result.error)}`
    );
    return undefined;
  }

  return result.value.permalink;
};

const buildTraceabilitySection = (permalink?: string): string => {
  const linkValue = permalink
    ? `[Slack request](${permalink})`
    : "Slack request link unavailable";
  return `${TRACEABILITY_HEADER}\n- ${BOT_CREDIT}\n- Request: ${linkValue}`;
};

export const appendTraceabilitySection = (
  description: string,
  permalink?: string
): string => {
  if (
    description.includes(TRACEABILITY_HEADER) ||
    description.includes(BOT_CREDIT)
  ) {
    return description;
  }

  const trimmedDescription = description.trimEnd();
  const separator = trimmedDescription.length ? "\n\n" : "";
  return `${trimmedDescription}${separator}${buildTraceabilitySection(permalink)}`;
};
