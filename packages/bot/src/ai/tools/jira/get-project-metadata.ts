/**
 * Get Project Metadata Tool
 * Fetches comprehensive metadata about a Jira project including required fields
 */

import { fetchProjectMetadata } from "@bot/jira/metadata";
import type { AppError } from "@bot/utils/errors";
import { asSchema, tool } from "ai";
import type { Version3Client } from "jira.js";
import type { ResultAsync } from "neverthrow";
import { z } from "zod";
import { isUnauthorizedError } from "./create-jira-ticket-guards";

// Zod schema for allowed values
const allowedValueSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  value: z.string().optional(),
});

type AllowedValue = z.infer<typeof allowedValueSchema>;

/**
 * Format allowed values for a field
 */
function formatAllowedValues(
  allowedValues: readonly AllowedValue[] | undefined
): string {
  if (!allowedValues || allowedValues.length === 0) {
    return "";
  }

  const samples = allowedValues
    .slice(0, 3)
    .map((v) => v.name ?? v.value)
    .filter(Boolean)
    .join(", ");

  const more = allowedValues.length > 3 ? "..." : "";
  return ` [${allowedValues.length} values: ${samples}${more}]`;
}

// Zod schema for issue type with required fields
const requiredFieldSchema = z.object({
  key: z.string(),
  name: z.string(),
  allowedValues: z.array(allowedValueSchema).optional(),
});

const issueTypeWithRequiredFieldsSchema = z.object({
  name: z.string(),
  requiredFields: z.array(requiredFieldSchema),
});

type IssueTypeWithRequiredFields = z.infer<
  typeof issueTypeWithRequiredFieldsSchema
>;

const parseIssueType = (
  issueType: unknown
): IssueTypeWithRequiredFields | null => {
  const result = issueTypeWithRequiredFieldsSchema.safeParse(issueType);
  return result.success ? result.data : null;
};

function logRequiredFieldsDetails(issueTypes: unknown): void {
  if (!Array.isArray(issueTypes)) {
    return;
  }

  console.log("   📋 Issue types with required fields:");
  const parsedTypes = issueTypes
    .map(parseIssueType)
    .filter((t): t is IssueTypeWithRequiredFields => t !== null);

  const detailLines = parsedTypes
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

// ── Token-optimization helpers ──────────────────────────────────────────

const MAX_ALLOWED_VALUES = 10;

export interface CompactAllowedValue {
  id?: string;
  name?: string;
  value?: string;
}

function truncateAllowedValues(
  values: readonly { id?: string; name?: string; value?: string }[] | undefined
): { values: readonly CompactAllowedValue[]; totalCount: number } | undefined {
  if (!values || values.length === 0) {
    return undefined;
  }

  const compact = values.slice(0, MAX_ALLOWED_VALUES).map((v) => ({
    ...(v.id !== undefined ? { id: v.id } : {}),
    ...(v.name !== undefined ? { name: v.name } : {}),
    ...(v.value !== undefined ? { value: v.value } : {}),
  }));

  return { values: compact, totalCount: values.length };
}

function getFormatHint(
  fieldType: string,
  hasAllowedValues: boolean
): string | undefined {
  if (hasAllowedValues && fieldType === "array") {
    return 'Use [{name:"value"}]';
  }
  if (hasAllowedValues) {
    return 'Use {name:"value"} or {id:"id"}';
  }
  if (fieldType === "array") {
    return "Wrap value in []";
  }
  if (fieldType === "number") {
    return "Use number directly";
  }
  return undefined;
}

export function createGetProjectMetadataTool(
  client: Version3Client,
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>,
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>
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
      "Jira project key to fetch metadata for"
    ),
  });

  return tool({
    description: `Get comprehensive metadata for a Jira project: issue types, required/optional fields, components, epics, and custom field allowed values.

IMPORTANT: Always call this tool BEFORE createJiraTicket. Different projects have different required fields and custom fields.

Returns per issue type:
- Field name, key, type, required/optional status
- Allowed values for constrained fields (with id, name, value)
- Both system fields (priority, labels, components, versions, fixVersions, reporter, etc.) and custom fields (acceptance criteria, story points, sprint, team, environment, severity, etc.)

Use this metadata to populate ALL required fields and relevant optional fields in createJiraTicket. For fields with allowedValues, you MUST use one of the provided options.`,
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
          ? await getClient({ forceRefresh: true }).andThen(runFetch)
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
          requiredFields: issueType.requiredFields.map((field) => {
            const truncated = truncateAllowedValues(field.allowedValues);
            const formatHint = getFormatHint(
              field.type,
              !!field.allowedValues?.length
            );
            return {
              key: field.key,
              name: field.name,
              type: field.type,
              ...(truncated
                ? {
                    allowedValues: truncated.values,
                    ...(truncated.totalCount > MAX_ALLOWED_VALUES
                      ? { totalAllowedValues: truncated.totalCount }
                      : {}),
                  }
                : {}),
              ...(formatHint ? { formatHint } : {}),
              customFieldId: field.customFieldId,
            };
          }),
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
            .map((field) => {
              const truncated = truncateAllowedValues(field.allowedValues);
              const formatHint = getFormatHint(
                field.type,
                !!field.allowedValues?.length
              );
              return {
                key: field.key,
                name: field.name,
                type: field.type,
                ...(truncated
                  ? {
                      allowedValues: truncated.values,
                      ...(truncated.totalCount > MAX_ALLOWED_VALUES
                        ? { totalAllowedValues: truncated.totalCount }
                        : {}),
                    }
                  : {}),
                ...(formatHint ? { formatHint } : {}),
              };
            }),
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
