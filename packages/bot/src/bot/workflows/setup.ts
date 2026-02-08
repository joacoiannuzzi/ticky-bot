/**
 * Setup workflow - redirects users to web dashboard for configuration
 */

import type { BotContext } from "@bot/bot/state";
import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { SlackCommandMiddlewareArgs } from "@slack/bolt";
import type { Block, KnownBlock } from "@slack/types";
import { ResultAsync } from "neverthrow";

export function handleSetupCommand(
  bot: BotContext,
  args: SlackCommandMiddlewareArgs
): ResultAsync<void, AppError> {
  return ResultAsync.fromPromise(
    (async () => {
      await args.ack();

      const teamId = args.body.team_id;

      // Check if this workspace is linked to an organization
      const org = await bot.db.getOrganizationBySlackTeam(teamId);

      const blocks: Array<KnownBlock | Block> = org
        ? buildLinkedWorkspaceBlocks(bot.config.webUrl, org.name)
        : buildUnlinkedWorkspaceBlocks(bot.config.webUrl);

      await args.respond({
        text: "Ticky Bot Configuration",
        blocks,
        response_type: "ephemeral",
      });
    })(),
    (error) => createSlackError("Failed to handle setup command", error)
  );
}

function buildLinkedWorkspaceBlocks(
  webUrl: string | undefined,
  orgName: string
): Array<KnownBlock | Block> {
  const dashboardUrl = webUrl
    ? `${webUrl}/organization/settings`
    : "your web dashboard";

  return [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Ticky Bot Configuration*\n\nThis workspace is linked to the organization *${orgName}*.`,
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `To manage integrations and settings, visit ${webUrl ? `<${dashboardUrl}|the organization settings>` : dashboardUrl}.`,
      },
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: "GitHub and Jira integrations are now managed through the web dashboard.",
        },
      ],
    },
  ];
}

function buildUnlinkedWorkspaceBlocks(
  webUrl: string | undefined
): Array<KnownBlock | Block> {
  const dashboardUrl = webUrl ?? "your web dashboard";

  return [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: "*Ticky Bot Configuration*\n\nThis Slack workspace is not linked to an organization.",
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `To use Ticky Bot, please:\n1. Create an organization in ${webUrl ? `<${dashboardUrl}|the web dashboard>` : dashboardUrl}\n2. Link this Slack workspace to your organization\n3. Connect your GitHub and Jira accounts`,
      },
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: "All configuration is now managed through the web dashboard.",
        },
      ],
    },
  ];
}
