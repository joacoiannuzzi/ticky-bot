/**
 * Slack modal workflow for selecting allowed GitHub orgs/repos
 * Currently redirects to web dashboard for configuration
 */

import type { BotContext } from "@bot/bot/state";
import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type {
  AllMiddlewareArgs,
  SlackActionMiddlewareArgs,
  SlackOptionsMiddlewareArgs,
  SlackViewMiddlewareArgs,
} from "@slack/bolt";
import { errAsync, ResultAsync } from "neverthrow";
import {
  CONFIGURE_REPOS_ACTION,
  ORG_SELECT_ACTION,
  REPO_SELECT_ACTION,
  SETTINGS_VIEW_ID,
} from "./repo-settings-constants";

export const handleOpenRepoSettings = (
  bot: BotContext,
  args: SlackActionMiddlewareArgs & AllMiddlewareArgs
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(args.ack(), (error) =>
    createSlackError("Failed to acknowledge action", error)
  ).andThen(() => {
    const teamId = args.body.team?.id ?? args.body.user?.team_id;
    if (!teamId) {
      return errAsync(createSlackError("Missing Slack team id"));
    }

    return ResultAsync.fromPromise(
      bot.db.getOrganizationBySlackTeam(teamId),
      (error) => createSlackError("Failed to fetch organization", error)
    ).andThen((org) => {
      const dashboardUrl = bot.config.webUrl
        ? `${bot.config.webUrl}/organization/settings`
        : "the web dashboard";

      const message = org
        ? `Repository settings are now managed via the web dashboard.\n\nVisit ${bot.config.webUrl ? `<${dashboardUrl}|organization settings>` : dashboardUrl} to configure allowed repositories.`
        : `This workspace is not linked to an organization. Please configure via ${dashboardUrl}.`;

      return ResultAsync.fromPromise(
        args.respond({ text: message, response_type: "ephemeral" }),
        (error) => createSlackError("Failed to send response", error)
      ).map(() => undefined);
    });
  });

export const handleRepoSettingsOptions = (
  _bot: BotContext,
  args: SlackOptionsMiddlewareArgs<"block_suggestion"> & AllMiddlewareArgs
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(
    (async () => {
      // No-op: Settings are now managed via web dashboard
      await args.ack({ options: [] });
    })(),
    (error) => createSlackError("Failed to load repo settings options", error)
  );

export const handleRepoSettingsSubmit = (
  _bot: BotContext,
  args: SlackViewMiddlewareArgs & AllMiddlewareArgs
): ResultAsync<void, AppError> =>
  ResultAsync.fromPromise(
    (async () => {
      await args.ack();
      // No-op: Settings are now managed via web dashboard
    })(),
    (error) => createSlackError("Failed to save repo settings", error)
  );

export const getRepoSettingsActionId = (): string => CONFIGURE_REPOS_ACTION;

export const getRepoSettingsViewId = (): string => SETTINGS_VIEW_ID;

export const getRepoSettingsOptionActionIds = (): {
  orgs: string;
  repos: string;
} => ({ orgs: ORG_SELECT_ACTION, repos: REPO_SELECT_ACTION });
