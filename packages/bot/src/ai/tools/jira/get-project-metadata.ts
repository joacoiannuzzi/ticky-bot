/**
 * Get Project Metadata Tool
 * Fetches comprehensive metadata about a Jira project including required fields
 */

import { fetchProjectMetadata } from "@bot/jira/metadata";
import { asSchema, tool } from "ai";
import type { Version3Client } from "jira.js";
import { z } from "zod";

/**
 * Format allowed values for a field
 */
function formatAllowedValues(
  allowedValues:
    | Array<{ id?: string; name?: string; value?: string }>
    | undefined
): string {
  if (!allowedValues || allowedValues.length === 0) {
    return "";
  }

  const samples = allowedValues
    .slice(0, 3)
    .map((v) => v.name || v.value)
    .filter(Boolean)
    .join(", ");

  const more = allowedValues.length > 3 ? "..." : "";
  return ` [${allowedValues.length} values: ${samples}${more}]`;
}

/**
 * Log required fields with details for debugging
 */
interface RequiredField {
  key: string;
  name: string;
  allowedValues?: Array<{ id?: string; name?: string; value?: string }>;
}

interface IssueTypeWithRequiredFields {
  name: string;
  requiredFields: RequiredField[];
}

function isIssueTypeWithRequiredFields(
  issueType: unknown
): issueType is IssueTypeWithRequiredFields {
  return (
    typeof issueType === "object" &&
    issueType !== null &&
    "name" in issueType &&
    typeof issueType.name === "string" &&
    "requiredFields" in issueType &&
    Array.isArray(issueType.requiredFields)
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getStatusCode = (error: unknown): number | null => {
  if (isRecord(error)) {
    if ("cause" in error) {
      return getStatusCode(error.cause);
    }

    if (typeof error.status === "number") {
      return error.status;
    }

    if (isRecord(error.response) && typeof error.response.status === "number") {
      return error.response.status;
    }
  }

  return null;
};

const isUnauthorizedError = (error: unknown): boolean =>
  getStatusCode(error) === 401;

function logRequiredFieldsDetails(issueTypes: unknown): void {
  if (!Array.isArray(issueTypes)) {
    return;
  }

  console.log("   📋 Issue types with required fields:");
  const detailLines = issueTypes
    .filter(isIssueTypeWithRequiredFields)
    .filter((issueType) => issueType.requiredFields.length > 0)
    .flatMap((issueType) => [
      `      - ${issueType.name}:`,
      ...issueType.requiredFields.map((field) => {
        const valueInfo = formatAllowedValues(field.allowedValues);
        return `         * ${field.name} (${field.key})${valueInfo}`;
      }),
    ]);

  if (detailLines.length > 0) {
    console.log(detailLines.join("\n"));
  }
}

export function createGetProjectMetadataTool(
  client: Version3Client,
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>,
  getClient?: (options?: { forceRefresh?: boolean }) => Promise<Version3Client>
) {
  const projectKeyEnum =
    availableProjects.length > 0 && availableProjects[0]
      ? z.enum([
          availableProjects[0].key,
          ...availableProjects.slice(1).map((p) => p.key),
        ])
      : z.string();

  const schema = z.object({
    projectKey: projectKeyEnum.describe(
      `Jira project key to fetch metadata for. Available projects: ${availableProjects.map((p) => `${p.key} (${p.name})`).join(", ")}`
    ),
  });

  return tool({
    description: `Get comprehensive metadata for a Jira project including:
- Available issue types (Task, Bug, Story, etc.)
- Required fields for each issue type
- Important optional fields (system fields + commonly used custom fields)
- Available components
- Available epics (keys and summaries)
- Custom field information with allowed values

IMPORTANT: Always call this tool BEFORE creating a Jira ticket to understand what fields are required for the target project and issue type. Different projects may have different required fields and custom fields.

The tool returns detailed information about each issue type including:
- Field name and key (e.g., "components", "customfield_10532")
- Whether the field is required or optional
- Field type (string, array, version, etc.)
- Allowed values for fields with constrained options (with id, name, value for each option)

IMPORTANT FIELDS: The tool returns both system fields and custom fields including:
SYSTEM FIELDS:
- Priority, Labels, Components, Assignee (standard fields)
- Versions (Affects Versions - often required for Bugs), Fix Versions
- Due Date, Reporter, Parent Issue

CUSTOM FIELDS:
- Acceptance Criteria, Story Points, Epic Link, Sprint, Team, Environment
- Severity, Discovered, Reproduction Steps, Test fields
- Any other commonly used custom fields

Use this metadata to:
1. Populate ALL required fields (in customFields parameter if they're custom fields)
2. Use important optional fields when relevant:
   - Versions/Fix Versions for Bugs
   - Story Points for Stories/Tasks
   - Environment/Severity for Bugs
3. Ensure field values match allowedValues constraints`,
    inputSchema: asSchema(schema),
    execute: async (input: z.infer<typeof schema>) => {
      console.log(
        `\n📋 [getProjectMetadata] Fetching metadata for: ${input.projectKey}`
      );

      const runFetch = (jiraClient: Version3Client) =>
        fetchProjectMetadata(jiraClient, input.projectKey);

      const initialResult = await runFetch(client);
      const refreshedResult =
        initialResult.isErr() &&
        isUnauthorizedError(initialResult.error) &&
        getClient
          ? await runFetch(await getClient({ forceRefresh: true }))
          : initialResult;

      if (refreshedResult.isErr()) {
        const errorMsg = refreshedResult.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
        };
      }

      const metadata = refreshedResult.value;
      console.log(`   ✅ Fetched metadata for: ${metadata.projectName}`);

      // Format the response for the AI
      const response = {
        success: true,
        projectKey: metadata.projectKey,
        projectName: metadata.projectName,
        issueTypes: metadata.issueTypes.map((issueType) => ({
          name: issueType.name,
          requiredFields: issueType.requiredFields.map((field) => ({
            key: field.key,
            name: field.name,
            type: field.type,
            allowedValues: field.allowedValues?.map((v) => ({
              id: v.id,
              name: v.name,
              value: v.value,
            })),
            customFieldId: field.customFieldId,
          })),
          optionalFields: issueType.optionalFields
            .filter((field) => {
              // Include commonly used system fields
              const isCommonSystemField =
                field.key === "priority" ||
                field.key === "labels" ||
                field.key === "components" ||
                field.key === "assignee" ||
                field.key === "versions" || // Affects Versions (commonly required for Bugs)
                field.key === "fixVersions" || // Fix Versions
                field.key === "duedate" || // Due Date
                field.key === "reporter" || // Reporter
                field.key === "parent"; // Parent Issue (for subtasks/epics)

              if (isCommonSystemField) {
                return true;
              }

              // For custom fields, check if they're commonly important
              const fieldNameLower = field.name.toLowerCase();

              // Include well-known custom field patterns
              const importantPatterns = [
                "acceptance",
                "criteria",
                "story points",
                "story point",
                "epic",
                "sprint",
                "team",
                "environment",
                "severity",
                "discovered",
                "found",
                "reproduction",
                "steps",
                "expected",
                "actual",
                "test",
                "definition of done",
                "dod",
              ];

              return importantPatterns.some((pattern) =>
                fieldNameLower.includes(pattern)
              );
            })
            .map((field) => ({
              key: field.key,
              name: field.name,
              type: field.type,
              allowedValues: field.allowedValues?.map((v) => ({
                id: v.id,
                name: v.name,
                value: v.value,
              })),
            })),
        })),
        components: metadata.components.map((c) => c.name),
        epics: metadata.epics.map((epic) => ({
          key: epic.key,
          summary: epic.summary,
        })),
      };

      // Log required fields with their details for debugging
      logRequiredFieldsDetails(response.issueTypes);

      return response;
    },
  });
}
