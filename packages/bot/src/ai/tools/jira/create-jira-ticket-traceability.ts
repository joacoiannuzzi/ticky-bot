import type { WebClient } from "@slack/web-api";

const TRACEABILITY_HEADER = "## Traceability";
const BOT_CREDIT = "Created by Ticky Bot";

export const getSlackMessagePermalink = async (params: {
  slackClient: WebClient;
  channel: string;
  messageTs: string;
}): Promise<string | undefined> => {
  try {
    const result = await params.slackClient.chat.getPermalink({
      channel: params.channel,
      message_ts: params.messageTs,
    });
    return result.permalink;
  } catch (error) {
    console.log(
      `   ⚠️  Warning: Failed to fetch Slack permalink: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return undefined;
  }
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
