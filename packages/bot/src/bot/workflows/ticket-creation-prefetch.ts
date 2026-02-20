/**
 * Ticket Creation Prefetch
 * Pre-fetches Jira project metadata before the agent starts,
 * so it can be injected into the initial prompt — eliminating
 * the getProjectMetadata tool call (1-2 LLM steps saved).
 *
 * NOTE: We intentionally do NOT pre-load the repository file tree.
 * Injecting the full tree into the prompt causes the model to
 * over-explore (more searchRepository + readFiles calls than needed).
 * The agent should call listRepositoryFiles as a tool when needed.
 */

import { fetchProjectMetadata, type ProjectMetadata } from "@bot/jira/metadata";
import type { FieldInfo } from "@bot/jira/metadata-fields";
import type { AppError } from "@bot/utils/errors";
import { createSlackError } from "@bot/utils/errors";
import type { Version3Client } from "jira.js";
import type { ResultAsync } from "neverthrow";

// ── Types ────────────────────────────────────────────────────────────────────

export interface PrefetchedData {
  readonly projectMetadata: string;
  readonly rawMetadata: ProjectMetadata;
}

interface PrefetchParams {
  readonly jiraClient: Version3Client;
  readonly projectKey: string;
}

// ── Compact field formatting ─────────────────────────────────────────────────

/**
 * Format a field into a compact single-line representation.
 * Only includes allowed values for fields that NEED them (select/multiselect).
 * Keeps the output minimal so it doesn't bloat the system prompt.
 */
const formatFieldCompact = (field: FieldInfo): string => {
  const allowedSuffix =
    field.allowedValues && field.allowedValues.length > 0
      ? ` [${field.allowedValues
          .slice(0, 8)
          .map((v) => v.name ?? v.value ?? v.id ?? "?")
          .join(
            ", "
          )}${field.allowedValues.length > 8 ? `, ... +${field.allowedValues.length - 8} more` : ""}]`
      : "";

  const customSuffix = field.customFieldId ? ` (${field.customFieldId})` : "";

  return `  - ${field.key}: ${field.name} (${field.type})${customSuffix}${allowedSuffix}`;
};

// ── Important optional field filter ──────────────────────────────────────────

const COMMON_SYSTEM_FIELDS = new Set([
  "priority",
  "labels",
  "components",
  "assignee",
  "parent",
]);

const IMPORTANT_PATTERNS = [
  "acceptance",
  "criteria",
  "story points",
  "epic",
  "sprint",
  "severity",
] as const;

const isImportantOptionalField = (field: FieldInfo): boolean => {
  if (COMMON_SYSTEM_FIELDS.has(field.key)) {
    return true;
  }

  const fieldNameLower = field.name.toLowerCase();
  return IMPORTANT_PATTERNS.some((pattern) => fieldNameLower.includes(pattern));
};

// ── Format metadata (compact, text-based) ────────────────────────────────────

/**
 * Format Jira project metadata into a compact text summary.
 * Uses a terse text format instead of full JSON to minimize token count.
 * Includes only issue type names, required fields, and key optional fields.
 */
const formatPrefetchedMetadata = (metadata: ProjectMetadata): string => {
  const issueTypeBlocks = metadata.issueTypes.map((issueType) => {
    const requiredLines = issueType.requiredFields.map(formatFieldCompact);
    const importantOptional = issueType.optionalFields.filter(
      isImportantOptionalField
    );
    const optionalLines = importantOptional.map(formatFieldCompact);

    return [
      `[${issueType.name}]`,
      "Required:",
      ...requiredLines,
      ...(optionalLines.length > 0 ? ["Key optional:", ...optionalLines] : []),
    ].join("\n");
  });

  const componentNames =
    metadata.components.length > 0
      ? `Components: ${metadata.components.map((c) => c.name).join(", ")}`
      : "";

  const epicList =
    metadata.epics.length > 0
      ? `Epics: ${metadata.epics
          .slice(0, 10)
          .map((e) => `${e.key} (${e.summary})`)
          .join(
            ", "
          )}${metadata.epics.length > 10 ? ` ... +${metadata.epics.length - 10} more` : ""}`
      : "";

  return [
    `Project: ${metadata.projectKey} (${metadata.projectName})`,
    "",
    ...issueTypeBlocks,
    "",
    componentNames,
    epicList,
  ]
    .filter((line) => line.length > 0)
    .join("\n");
};

// ── Main prefetch function ───────────────────────────────────────────────────

/**
 * Pre-fetch Jira project metadata.
 * Returns a formatted string ready to inject into the agent's prompt.
 *
 * Only fetches metadata (not file tree). The agent discovers
 * the repository structure via listRepositoryFiles / searchRepository tools.
 */
export const prefetchAgentData = (
  params: PrefetchParams
): ResultAsync<PrefetchedData, AppError> => {
  console.log(`📋 Pre-fetching metadata for project: ${params.projectKey}`);

  return fetchProjectMetadata(params.jiraClient, params.projectKey)
    .mapErr((error) =>
      createSlackError(`Pre-fetch failed: ${error.message}`, error.cause)
    )
    .map((metadata) => {
      const projectMetadata = formatPrefetchedMetadata(metadata);

      console.log(
        `   ✅ Pre-fetched: ${metadata.issueTypes.length} issue types, ${metadata.components.length} components`
      );

      return {
        projectMetadata,
        rawMetadata: metadata,
      };
    });
};
