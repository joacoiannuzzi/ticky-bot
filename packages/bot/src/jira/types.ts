/**
 * Jira API types
 * Error response structures for Jira API interactions
 */

import { z } from "zod";

/**
 * Jira API Error Response
 */

const jiraErrorMessageSchema = z.object({
  message: z.string(),
  errorMessages: z.array(z.string()).optional(),
  errors: z.record(z.string(), z.string()).optional(),
});

type JiraErrorMessage = z.infer<typeof jiraErrorMessageSchema>;

const jiraApiErrorSchema = z.object({
  response: z
    .object({
      status: z.number(),
      statusText: z.string(),
      data: jiraErrorMessageSchema,
    })
    .optional(),
  message: z.string(),
  name: z.string(),
});

type JiraApiError = z.infer<typeof jiraApiErrorSchema>;

/**
 * Helper type guards using Zod validation
 */

export function isJiraApiError(error: unknown): error is JiraApiError {
  return jiraApiErrorSchema.safeParse(error).success;
}

export function hasJiraErrorMessages(data: unknown): data is JiraErrorMessage {
  return jiraErrorMessageSchema.safeParse(data).success;
}
