/**
 * Create Jira Ticket Tool
 * Creates Jira tickets with rich formatting
 */

import type { FieldInfo } from "@bot/jira/metadata-fields";
import { postTicketCreated, updateStatusMessage } from "@bot/slack/messages";
import { type AppError, getErrorMessage } from "@bot/utils/errors";
import type { WebClient } from "@slack/web-api";
import { asSchema, tool } from "ai";
import type { Version3Client } from "jira.js";
import { ResultAsync } from "neverthrow";
import { z } from "zod";
import {
  createIssueWithRetry,
  getIssueTypeFields,
} from "./create-jira-ticket-api";
import { applyFieldOverrides } from "./create-jira-ticket-fields";
import { getFilesReadError } from "./create-jira-ticket-guards";
import { logTicketCreation } from "./create-jira-ticket-logging";
import {
  buildBrowseUrl,
  buildTicketFromInput,
} from "./create-jira-ticket-payload";
import {
  appendTraceabilitySection,
  getSlackMessagePermalink,
} from "./create-jira-ticket-traceability";

const createTicketSchema = (
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>
) => {
  const projectKeyEnum =
    availableProjects.length > 0 && availableProjects[0]
      ? z.enum([
          availableProjects[0].key,
          ...availableProjects.slice(1).map((p) => p.key),
        ])
      : z.string();

  return z.object({
    projectKey: projectKeyEnum.describe(
      `Jira project key where the ticket will be created. Available projects: ${availableProjects
        .map((p) => `${p.key} (${p.name})`)
        .join(", ")}`
    ),
    title: z
      .string()
      .max(100)
      .describe("Clear, actionable title for the Jira ticket (max 100 chars)"),
    description: z
      .string()
      .describe(
        "Detailed description with context in Markdown format. Use standard Markdown syntax (headings, lists, code blocks, links, etc.). IMPORTANT: Do NOT nest formatting marks - avoid combining code formatting (`text`) with italic (*text*) or bold (**text**) on the same text. ADF format does not support nested marks."
      ),
    type: z
      .string()
      .describe(
        "Issue type (e.g., Task, Bug, Story, Epic). MUST match one of the issue types from getProjectMetadata for this project."
      ),
    priority: z
      .enum(["Highest", "High", "Medium", "Low", "Lowest"])
      .optional()
      .describe("Priority level based on urgency and impact"),
    labels: z
      .array(z.string())
      .optional()
      .describe(
        "Relevant labels (e.g., ['backend', 'api', 'bug', 'frontend', 'ui'])"
      ),
    components: z
      .array(z.string())
      .optional()
      .describe(
        "Component names (must match components from getProjectMetadata)"
      ),
    customFields: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        `Custom field values for ALL required custom fields + relevant optional custom fields. Use field keys from getProjectMetadata.

CRITICAL - Field Value Formats:
- For fields with type "array": ALWAYS wrap the value in an array []
  Example: {"customfield_10501": [{"name": "Not Started"}]}
- For fields with allowedValues: Use {name: "value"} or {id: "id"} format from the allowed values
  Example: {"customfield_10532": {"name": "User Report"}}
- For version fields: Use [{name: "version"}] format
  Example: {"versions": [{"name": "1.0"}]}
- For simple string/number fields: Use the value directly
  Example: {"customfield_12345": "some value"}
- For Story Points: Use a number directly
  Example: {"customfield_10016": 5}

IMPORTANT - Check metadata for these important fields:
SYSTEM FIELDS (commonly required):
- versions (Affects Versions): Often required for Bugs - {"versions": [{"name": "version"}]}
- fixVersions (Fix Versions): When bug will be fixed - {"fixVersions": [{"name": "version"}]}
- duedate: If there's a deadline

CUSTOM FIELDS (context-dependent):
- Acceptance Criteria: Use custom field if available (don't use acceptanceCriteria parameter)
- Story Points: Add for Stories/Tasks
- Environment/Severity: Add for Bugs
- Sprint/Epic/Team: Add if relevant

Always check the allowedValues array in getProjectMetadata to use valid values.`
      ),
    epicKey: z
      .string()
      .optional()
      .describe(
        "Epic issue key to link this ticket under an epic (e.g., FRONT-123)."
      ),
    acceptanceCriteria: z
      .array(z.string())
      .optional()
      .describe(
        "Specific, testable criteria that define when the ticket is complete. Provide these whenever possible, even if optional. Each item should be a markdown-formatted string. Avoid nested formatting (do not combine code formatting with italic/bold)."
      ),
    technicalDetails: z
      .array(z.string())
      .optional()
      .describe(
        "Technical implementation notes, file references, and hints. Use markdown formatting with code blocks for file paths. Avoid nested formatting (do not combine code formatting with italic/bold)."
      ),
    codeReferences: z
      .array(
        z.object({
          file: z.string().describe("File path (e.g., 'src/api/posts.ts')"),
          url: z
            .string()
            .describe(
              "GitHub URL to the file (e.g., 'https://github.com/...')"
            ),
          description: z
            .string()
            .optional()
            .describe("Brief description of why this file is relevant"),
        })
      )
      .optional()
      .describe("Array of relevant code files explored during ticket creation"),
  });
};

// Zod schema for Jira user response
const jiraUserSchema = z.object({
  accountId: z.string(),
});

const fetchAccountId = (
  jiraClient: Version3Client
): ResultAsync<string | null, unknown> =>
  ResultAsync.fromPromise(
    jiraClient.myself.getCurrentUser(),
    (error) => error
  ).map((user) => {
    const parsed = jiraUserSchema.safeParse(user);
    if (!parsed.success) {
      console.warn("Jira current user response missing accountId");
      return null;
    }
    return parsed.data.accountId;
  });

const getReporterAccountId = async (params: {
  client: Version3Client;
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>;
}): Promise<string | null> => {
  const result = await fetchAccountId(params.client);

  if (result.isOk() && result.value) {
    return result.value;
  }

  if (result.isErr()) {
    console.error(
      "Failed to fetch Jira current user:",
      getErrorMessage(result.error)
    );
  }

  if (!params.getClient) {
    return null;
  }

  const refreshResult = await params.getClient({ forceRefresh: true });
  if (refreshResult.isErr()) {
    console.error(
      "Failed to refresh Jira client:",
      getErrorMessage(refreshResult.error)
    );
    return null;
  }

  const retryResult = await fetchAccountId(refreshResult.value);

  if (retryResult.isErr()) {
    console.error(
      "Failed to fetch Jira current user after refresh:",
      getErrorMessage(retryResult.error)
    );
    return null;
  }

  return retryResult.value;
};

// Zod schema for reporter field
const reporterFieldSchema = z.union([
  z.object({ accountId: z.string() }),
  z.object({ id: z.string() }),
]);

const isValidReporterField = (value: unknown): boolean =>
  reporterFieldSchema.safeParse(value).success;

const applyReporterIfRequired = async <
  T extends { customFields?: Record<string, unknown> | undefined },
>(params: {
  input: T;
  fields: readonly FieldInfo[];
  client: Version3Client;
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>;
}): Promise<T> => {
  const reporterRequired = params.fields.some(
    (field) => field.key === "reporter" && field.required
  );
  const baseCustomFields = params.input.customFields ?? {};
  const reporterValue = baseCustomFields.reporter;
  const hasValidReporter = isValidReporterField(reporterValue);

  if (hasValidReporter) {
    return params.input;
  }

  const reporterAccountId = await getReporterAccountId({
    client: params.client,
    ...(params.getClient ? { getClient: params.getClient } : {}),
  });

  if (!reporterAccountId) {
    if (reporterRequired) {
      console.warn(
        "Reporter is required but could not be resolved from Jira credentials."
      );
    }
    return params.input;
  }

  return {
    ...params.input,
    customFields: {
      ...baseCustomFields,
      reporter: { accountId: reporterAccountId },
    },
  };
};

const updateTicketStatusMessage = async (params: {
  statusMessageTs?: string;
  client: WebClient;
  channel: string;
}): Promise<void> => {
  if (!params.statusMessageTs) {
    return;
  }

  const updateResult = await updateStatusMessage(
    params.client,
    params.channel,
    params.statusMessageTs,
    ":hourglass_flowing_sand: Creating Jira ticket...",
    { showCancelButton: false }
  );

  if (updateResult.isErr()) {
    console.error("Failed to update status message:", updateResult.error);
  }
};

const notifyTicketCreated = async (params: {
  client: WebClient;
  channel: string;
  threadTs: string;
  ticketKey: string;
  ticketTitle: string;
  ticketUrl: string;
  ticketType: string;
  ticketPriority: string;
}): Promise<void> => {
  const slackResult = await postTicketCreated(
    params.client,
    params.channel,
    params.threadTs,
    params.ticketKey,
    params.ticketTitle,
    params.ticketUrl,
    params.ticketType,
    params.ticketPriority
  );

  if (slackResult.isErr()) {
    console.log(
      `   ⚠️  Warning: Failed to post to Slack: ${slackResult.error.message}`
    );
    return;
  }

  console.log("   ✅ Notification posted to Slack");
};

export function createJiraTicketTool(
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
  getClient?: (options?: {
    forceRefresh?: boolean;
  }) => ResultAsync<Version3Client, AppError>,
  options?: {
    minimumFilesRead?: number;
    getFilesReadCount?: () => number;
    statusMessageTs?: string;
  }
) {
  const schema = createTicketSchema(availableProjects);

  return tool({
    description: `Create a Jira ticket in one of the available projects. A Slack notification will be automatically posted when the ticket is created successfully.

CRITICAL WORKFLOW:
1. FIRST call getProjectMetadata to understand required fields for the target project and issue type
2. THEN call this tool with ALL required fields populated

IMPORTANT: Different projects have different required fields. Some may require:
- Components (components field or component IDs)
- Affects versions (versions array)
- Custom fields (e.g., "Discovered", "Story Points", etc.)

Always consult getProjectMetadata BEFORE creating a ticket to ensure you provide all required fields.

Fields:
- projectKey: string - Target project
- title: string (max 100 chars)
- description: Markdown string (converted to ADF automatically)
- type: string - Issue type from getProjectMetadata
- priority: optional "Highest" | "High" | "Medium" | "Low" | "Lowest"
- labels: optional string[]
- components: optional string[] - Component names from getProjectMetadata
- customFields: optional object - ALL required fields (system + custom) + relevant optional fields
  * Always populate relevant optional fields when the context supports them
  * Check metadata for important fields including:
  * SYSTEM FIELDS: versions (Affects Versions - often required for Bugs), fixVersions, duedate
  * CUSTOM FIELDS: Acceptance Criteria, Story Points, Environment, Severity, Sprint, Epic, Team
  * For Acceptance Criteria custom field: add here and skip acceptanceCriteria parameter
  * For Versions: {"versions": [{"name": "version name"}]} - often required for Bugs
  * For Story Points: add estimation for Stories/Tasks
  * For Environment/Severity: add for Bugs
- epicKey: optional string - link this ticket under an epic (e.g., FRONT-123)
- acceptanceCriteria: optional string[] - ONLY use if no custom field for acceptance criteria exists
- technicalDetails: optional string[]
- codeReferences: optional array of {file, url, description}

CRITICAL FORMATTING RULE: Do NOT nest formatting marks. ADF format does not support combining code formatting with italic/bold on the same text.
- ✅ Good: \`likePost\` (code only) or *likePost* (italic only) or **likePost** (bold only)
- ❌ Bad: *\`likePost\`* (code inside italic) or \`*likePost*\` (italic inside code)`,
    inputSchema: asSchema(schema),
    execute: async (input: z.infer<typeof schema>) => {
      await updateTicketStatusMessage({
        client: slackClient,
        channel,
        ...(options?.statusMessageTs
          ? { statusMessageTs: options.statusMessageTs }
          : {}),
      });

      const filesReadError = getFilesReadError(options ?? {});
      if (filesReadError) {
        console.log(`   ❌ ERROR: ${filesReadError}`);
        return {
          success: false,
          error: filesReadError,
        };
      }

      logTicketCreation(input);

      const requestPermalink = await getSlackMessagePermalink({
        slackClient,
        channel,
        messageTs: threadTs,
      });
      const ticketInput = {
        ...input,
        description: appendTraceabilitySection(
          input.description,
          requestPermalink
        ),
      };

      const fields = await getIssueTypeFields(
        client,
        input.projectKey,
        input.type,
        getClient
      );
      const resolvedInput = await applyReporterIfRequired({
        input: ticketInput,
        fields,
        client,
        ...(getClient ? { getClient } : {}),
      });
      const overrides = applyFieldOverrides({ input: resolvedInput, fields });
      const ticket = buildTicketFromInput({ ...resolvedInput, ...overrides });

      const createResult = await createIssueWithRetry({
        client,
        projectKey: input.projectKey,
        ticket,
        ...(getClient ? { getClient } : {}),
      });

      if ("error" in createResult) {
        console.log(`   ❌ ERROR: ${createResult.error}`);
        return {
          success: false,
          error: createResult.error,
        };
      }

      const issue = createResult.issue;
      console.log(`   ✅ Ticket created: ${issue.key}`);

      const browseUrl = buildBrowseUrl(issue.self, issue.key, jiraSiteUrl);
      console.log(`   🔗 URL: ${browseUrl}`);

      await notifyTicketCreated({
        client: slackClient,
        channel,
        threadTs,
        ticketKey: issue.key,
        ticketTitle: ticket.title,
        ticketUrl: browseUrl,
        ticketType: ticket.type,
        ticketPriority: ticket.priority,
      });

      return {
        success: true,
        ticketKey: issue.key,
        ticketId: issue.id,
        ticketUrl: browseUrl,
        message: `Successfully created Jira ticket ${issue.key}`,
      };
    },
  });
}
