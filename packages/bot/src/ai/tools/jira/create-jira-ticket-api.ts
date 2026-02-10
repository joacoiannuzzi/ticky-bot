import { fetchProjectMetadata } from "@bot/jira/metadata";
import type { FieldInfo } from "@bot/jira/metadata-fields";
import { createTicket } from "@bot/jira/tickets";
import type { JiraIssue, JiraTicket } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import type { Version3Client } from "jira.js";
import type { ResultAsync } from "neverthrow";
import { isUnauthorizedError } from "./create-jira-ticket-guards";

type CreateIssueResult = { issue: JiraIssue } | { error: string };

const buildCreateTicketError = (errorMsg: string): string => {
  if (errorMsg.includes("required") || errorMsg.includes("Required")) {
    return `${errorMsg}\n\nIMPORTANT: Call getProjectMetadata again to see ALL required fields for this issue type and their allowed values. Make sure to populate ALL required fields in customFields parameter.`;
  }

  return errorMsg;
};

export const createIssueWithRetry = async (params: {
  client: Version3Client;
  projectKey: string;
  ticket: JiraTicket;
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>;
}): Promise<CreateIssueResult> => {
  const runCreate = (jiraClient: Version3Client) =>
    createTicket(jiraClient, params.projectKey, params.ticket);
  const initialIssueResult = await runCreate(params.client);
  const refreshedIssueResult =
    initialIssueResult.isErr() &&
    isUnauthorizedError(initialIssueResult.error) &&
    params.getClient
      ? await params.getClient({ forceRefresh: true }).andThen(runCreate)
      : initialIssueResult;

  if (refreshedIssueResult.isErr()) {
    return {
      error: buildCreateTicketError(refreshedIssueResult.error.message),
    };
  }

  return { issue: refreshedIssueResult.value };
};

export const getIssueTypeFields = async (
  client: Version3Client,
  projectKey: string,
  issueTypeName: string,
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>
): Promise<FieldInfo[]> => {
  const runFetch = (jiraClient: Version3Client) =>
    fetchProjectMetadata(jiraClient, projectKey);

  const initialResult = await runFetch(client);
  const refreshedResult =
    initialResult.isErr() &&
    isUnauthorizedError(initialResult.error) &&
    getClient
      ? await getClient({ forceRefresh: true }).andThen(runFetch)
      : initialResult;

  if (refreshedResult.isErr()) {
    return [];
  }

  const issueType = refreshedResult.value.issueTypes.find(
    (issueType) => issueType.name === issueTypeName
  );
  if (!issueType) {
    return [];
  }

  return [...issueType.requiredFields, ...issueType.optionalFields];
};
