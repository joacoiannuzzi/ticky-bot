import { validateAdf } from "@bot/jira/adf-validator";
import type { JiraIssue, JiraTicket } from "@bot/types";
import {
  type AppError,
  createJiraError,
  getErrorMessage,
} from "@bot/utils/errors";
import type { Version3Client } from "jira.js";
import type { CreateIssue } from "jira.js/version3/parameters/index";
import { ok, Result, ResultAsync } from "neverthrow";
import { z } from "zod";
import { buildDescription } from "./adf";
import { jiraCreateIssueResponseSchema } from "./schemas";

const sanitizeLabels = (labels: string[]): string[] =>
  labels.map((label) =>
    label
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9\-_]/g, "")
      .toLowerCase()
  );

// Zod schemas for error parsing
const jiraErrorDataSchema = z.object({
  message: z.string().optional(),
  errorMessages: z.array(z.string()).optional(),
  errors: z.record(z.string(), z.string()).optional(),
});

const axiosResponseSchema = z.object({
  data: z.unknown().optional(),
  status: z.number().optional(),
  statusText: z.string().optional(),
});

const axiosErrorSchema = z.object({
  response: axiosResponseSchema.optional(),
});

const errorWithAxiosCauseSchema = z.object({
  cause: axiosErrorSchema,
});

const jiraApiErrorSchema = z.object({
  response: z
    .object({
      status: z.number(),
      statusText: z.string(),
      data: jiraErrorDataSchema.optional(),
    })
    .optional(),
  message: z.string(),
  name: z.string(),
});

type JiraErrorData = z.infer<typeof jiraErrorDataSchema>;

const formatJiraErrorData = (errorData: JiraErrorData): string | null => {
  if (errorData.errorMessages && errorData.errorMessages.length > 0) {
    return errorData.errorMessages.join(", ");
  }

  if (errorData.errors && Object.keys(errorData.errors).length > 0) {
    const stringifyResult = Result.fromThrowable(
      () => JSON.stringify(errorData.errors),
      () => null
    )();
    return stringifyResult.unwrapOr(null);
  }

  return null;
};

const tryStringifyErrorData = (data: unknown): string | null => {
  const stringifyResult = Result.fromThrowable(
    () => JSON.stringify(data),
    () => null
  )();

  const stringified = stringifyResult.unwrapOr(null);
  return stringified && stringified.length < 2000 ? stringified : null;
};

const extractMessageFromErrorData = (data: unknown): string | null => {
  const parsed = jiraErrorDataSchema.safeParse(data);
  if (parsed.success) {
    const message = formatJiraErrorData(parsed.data);
    if (message) {
      return message;
    }
  }

  return tryStringifyErrorData(data);
};

const extractErrorFromAxiosCause = (error: unknown): string | null => {
  const parsed = errorWithAxiosCauseSchema.safeParse(error);
  if (!parsed.success) {
    return null;
  }

  const { cause } = parsed.data;
  const response = cause.response;

  console.error("Jira API Error (from axios):", {
    status: response?.status,
    statusText: response?.statusText,
    data: response?.data,
  });

  if (!response?.data) {
    return null;
  }

  console.error(
    "Full Jira error response:",
    JSON.stringify(response.data, null, 2)
  );

  return extractMessageFromErrorData(response.data);
};

const extractJiraErrorDetails = (error: unknown): string => {
  const axiosMessage = extractErrorFromAxiosCause(error);
  if (axiosMessage) {
    return axiosMessage;
  }

  const parsed = jiraApiErrorSchema.safeParse(error);
  if (!parsed.success) {
    return getErrorMessage(error);
  }

  const jiraError = parsed.data;
  console.error("Jira API Error Details:", {
    message: jiraError.message,
    name: jiraError.name,
    status: jiraError.response?.status,
    statusText: jiraError.response?.statusText,
    data: jiraError.response?.data,
  });

  if (jiraError.response?.data) {
    console.error(
      "Full Jira error response:",
      JSON.stringify(jiraError.response.data, null, 2)
    );

    const message = formatJiraErrorData(jiraError.response.data);
    if (message) {
      return message;
    }
  }

  return jiraError.message;
};

export const createTicket = (
  client: Version3Client,
  projectKey: string,
  ticket: JiraTicket
): ResultAsync<JiraIssue, AppError> => {
  console.log("Building Jira ticket description...");
  const description = buildDescription(ticket);
  const sanitizedLabels = sanitizeLabels(ticket.labels);

  console.log("Creating Jira issue with:", {
    project: projectKey,
    summary: ticket.title,
    type: ticket.type,
    priority: ticket.priority,
    labels: sanitizedLabels,
  });

  const isValid = validateAdf(description);
  if (!isValid) {
    const error = createJiraError(
      "Generated ADF document is invalid. This may be due to unsupported nested markdown formatting (e.g., code blocks inside italic text)."
    );
    return ResultAsync.fromPromise(Promise.reject(error), () => error);
  }

  const baseFields: CreateIssue["fields"] = {
    project: { key: projectKey },
    summary: ticket.title,
    description,
    issuetype: { name: ticket.type },
    labels: sanitizedLabels,
  };

  const priorityField = ticket.priority
    ? { priority: { name: ticket.priority } }
    : {};

  const componentsField =
    ticket.components && ticket.components.length > 0
      ? { components: ticket.components.map((name) => ({ name })) }
      : {};

  const customFieldsEntries = ticket.customFields ?? {};

  const fields: CreateIssue["fields"] = {
    ...baseFields,
    ...priorityField,
    ...componentsField,
    ...customFieldsEntries,
  };

  return ResultAsync.fromPromise(
    client.issues.createIssue({ fields }),
    (error) => {
      console.error("Jira API Error - Full Error Object:", error);
      const errorDetails = extractJiraErrorDetails(error);
      const parsed = jiraApiErrorSchema.safeParse(error);
      const response = parsed.success ? parsed.data.response : undefined;
      const errors = response?.data?.errorMessages;
      return createJiraError(
        `Failed to create Jira ticket: ${errorDetails}`,
        error,
        response
          ? {
              statusCode: response.status,
              ...(errors ? { errors } : {}),
            }
          : undefined
      );
    }
  ).andThen((issueResponse) => {
    const parseResult = jiraCreateIssueResponseSchema.safeParse(issueResponse);
    if (!parseResult.success) {
      const error = createJiraError(
        "Invalid create issue response from Jira API",
        parseResult.error
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    console.log("Jira issue created successfully:", parseResult.data.key);
    return ok(parseResult.data);
  });
};
