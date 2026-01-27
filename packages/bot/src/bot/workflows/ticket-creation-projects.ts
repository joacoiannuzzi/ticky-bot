import { fetchAvailableProjects } from "@bot/jira/metadata";
import type { Version3Client } from "jira.js";
import type { BotState } from "../state";
import { isUnauthorizedError } from "./ticket-creation-utils";

export const fetchProjectsWithRefresh = async (params: {
  bot: BotState;
  teamId: string;
  jiraClient: Version3Client;
}): Promise<{
  jiraClient: Version3Client;
  projects: ReadonlyArray<{ key: string; name: string; description?: string }>;
}> => {
  const initialResult = await fetchAvailableProjects(params.jiraClient);
  if (initialResult.isOk()) {
    return { jiraClient: params.jiraClient, projects: initialResult.value };
  }

  if (!isUnauthorizedError(initialResult.error)) {
    throw initialResult.error;
  }

  const refreshedClient = await params.bot.getJiraClient(params.teamId, {
    forceRefresh: true,
  });
  const retryResult = await fetchAvailableProjects(refreshedClient);
  if (retryResult.isErr()) {
    throw retryResult.error;
  }

  return { jiraClient: refreshedClient, projects: retryResult.value };
};
