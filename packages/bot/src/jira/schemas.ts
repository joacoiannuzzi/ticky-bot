/**
 * Zod schemas for Jira API responses
 * Used for runtime validation instead of type casting
 */

import { z } from "zod";

/**
 * Schema for Jira issue type response
 */
const jiraIssueTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  subtask: z.boolean(),
  iconUrl: z.string().optional(),
  avatarId: z.number().optional(),
});

/**
 * Schema for array of issue types
 */
export const jiraIssueTypesArraySchema = z.array(jiraIssueTypeSchema);

/**
 * Schema for Jira issue creation response
 */
export const jiraCreateIssueResponseSchema = z.object({
  id: z.string(),
  key: z.string(),
  self: z.string(),
});

/**
 * Schema for field metadata
 */
const fieldSchema = z.object({
  required: z.boolean(),
  name: z.string(),
  key: z.string().optional(),
  fieldId: z.string().optional(),
  schema: z
    .object({
      type: z.string(),
      items: z.string().optional(),
      system: z.string().optional(),
      custom: z.string().optional(),
      customId: z.number().optional(),
    })
    .optional(),
  allowedValues: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().optional(),
        value: z.string().optional(),
      })
    )
    .optional(),
});

/**
 * Schema for issue type with fields
 */
const issueTypeMetadataSchema = z.object({
  id: z.string(),
  name: z.string(),
  subtask: z.boolean().optional(),
  fields: z.record(z.string(), fieldSchema).optional(),
});

/**
 * Schema for project create metadata response
 */
export const jiraCreateMetadataSchema = z.object({
  projects: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      name: z.string(),
      issuetypes: z.array(issueTypeMetadataSchema),
    })
  ),
});

export const jiraIssueSearchSchema = z.object({
  issues: z.array(
    z.object({
      key: z.string(),
      fields: z
        .object({
          summary: z.string().optional(),
          issuetype: z
            .object({
              name: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
    })
  ),
});
