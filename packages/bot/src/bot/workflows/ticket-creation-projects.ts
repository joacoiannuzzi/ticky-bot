import { fetchAvailableProjects } from "@bot/jira/metadata";
import type { BotState } from "../state";
import {
  type JiraClientResult,
  normalizeJiraClientResult,
} from "../state/clients";
import { isUnauthorizedError } from "./ticket-creation-utils";

export const fetchProjectsWithRefresh = async (params: {
  bot: BotState;
  teamId: string;
  jiraClient: JiraClientResult;
}): Promise<{
  jiraClient: JiraClientResult;
  projects: ReadonlyArray<{ key: string; name: string; description?: string }>;
}> => {
  const initialResult = await fetchAvailableProjects(params.jiraClient.client);
  if (initialResult.isOk()) {
    return { jiraClient: params.jiraClient, projects: initialResult.value };
  }

  if (!isUnauthorizedError(initialResult.error)) {
    throw initialResult.error;
  }

  const refreshedClient = normalizeJiraClientResult(
    await params.bot.getJiraClient(params.teamId, {
      forceRefresh: true,
    }),
    params.jiraClient.siteUrl
  );
  const retryResult = await fetchAvailableProjects(refreshedClient.client);
  if (retryResult.isErr()) {
    throw retryResult.error;
  }

  return { jiraClient: refreshedClient, projects: retryResult.value };
};
