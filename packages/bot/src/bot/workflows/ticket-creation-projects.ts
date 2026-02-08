import { fetchAvailableProjects } from "@bot/jira/metadata";
import type { AppError } from "@bot/utils/errors";
import { errAsync, type ResultAsync } from "neverthrow";
import type { BotContext } from "../state";
import {
  type JiraClientResult,
  normalizeJiraClientResult,
} from "../state/clients";
import { isUnauthorizedError } from "./ticket-creation-utils";

interface ProjectsResult {
  jiraClient: JiraClientResult;
  projects: ReadonlyArray<{ key: string; name: string; description?: string }>;
}

const fetchWithRefresh = (
  params: {
    bot: BotContext;
    teamId: string;
    jiraClient: JiraClientResult;
  },
  error: AppError
): ResultAsync<ProjectsResult, AppError> => {
  if (!isUnauthorizedError(error)) {
    return errAsync(error);
  }

  return params.bot
    .getJiraClient(params.teamId, { forceRefresh: true })
    .map((refreshedJiraClient) =>
      normalizeJiraClientResult(refreshedJiraClient, params.jiraClient.siteUrl)
    )
    .andThen((refreshedClient) =>
      fetchAvailableProjects(refreshedClient.client).map((projects) => ({
        jiraClient: refreshedClient,
        projects,
      }))
    );
};

export const fetchProjectsWithRefresh = (params: {
  bot: BotContext;
  teamId: string;
  jiraClient: JiraClientResult;
}): ResultAsync<ProjectsResult, AppError> =>
  fetchAvailableProjects(params.jiraClient.client)
    .map(
      (projects): ProjectsResult => ({
        jiraClient: params.jiraClient,
        projects,
      })
    )
    .orElse((error) => fetchWithRefresh(params, error));
