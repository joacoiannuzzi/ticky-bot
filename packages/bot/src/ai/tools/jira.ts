/**
 * Jira Tools for AI
 * Provides autonomous Jira ticket creation capabilities
 */

import type { WebClient } from "@slack/web-api";
import type { Version3Client } from "jira.js";
import { createJiraTicketTool } from "./jira/create-jira-ticket";
import { createGetProjectMetadataTool } from "./jira/get-project-metadata";

/**
 * Create Jira tools for the AI
 */
export function createJiraTools(
  client: Version3Client,
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>,
  slackClient: WebClient,
  channel: string,
  threadTs: string,
  jiraSiteUrl?: string,
  getClient?: (options?: { forceRefresh?: boolean }) => Promise<Version3Client>,
  options?: {
    minimumFilesRead?: number;
    getFilesReadCount?: () => number;
    statusMessageTs?: string;
  }
) {
  return {
    getProjectMetadata: createGetProjectMetadataTool(
      client,
      availableProjects,
      getClient
    ),
    createJiraTicket: createJiraTicketTool(
      client,
      availableProjects,
      slackClient,
      channel,
      threadTs,
      jiraSiteUrl,
      getClient,
      options
    ),
  };
}
