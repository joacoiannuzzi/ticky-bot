import { validateAdf } from "@bot/jira/adf-validator";
import { hasJiraErrorMessages, isJiraApiError } from "@bot/jira/types";
import type { JiraIssue, JiraTicket } from "@bot/types";
import {
  type AppError,
  createJiraError,
  getErrorMessage,
} from "@bot/utils/errors";
import type { Version3Client } from "jira.js";
import type { CreateIssue } from "jira.js/version3/parameters/index";
import { ok, ResultAsync } from "neverthrow";
import { buildDescription } from "./adf";
import { jiraCreateIssueResponseSchema } from "./schemas";

const sanitizeLabels = (labels: string[]): string[] =>
  labels.map((label) =>
    label
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9\-_]/g, "")
      .toLowerCase()
  );

interface AxiosErrorLike {
  response?: { data?: unknown; status?: number; statusText?: string };
}

const hasKey = <T extends string>(
  value: object,
  key: T
): value is Record<T, unknown> => key in value;

const isAxiosErrorLike = (value: unknown): value is AxiosErrorLike => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (!hasKey(value, "response")) {
    return true;
  }

  const response = value.response;
  return (
    response === undefined ||
    (typeof response === "object" && response !== null)
  );
};

const extractJiraErrorMessage = (errorData: unknown): string | null => {
  if (!hasJiraErrorMessages(errorData)) {
    return null;
  }

  const jiraError = errorData;
  if (jiraError.errorMessages && jiraError.errorMessages.length > 0) {
    return jiraError.errorMessages.join(", ");
  }
  if (jiraError.errors) {
    return JSON.stringify(jiraError.errors);
  }

  return null;
};

const extractErrorFromAxiosCause = (error: unknown): string | null => {
  if (
    typeof error !== "object" ||
    error === null ||
    !hasKey(error, "cause") ||
    typeof error.cause !== "object" ||
    error.cause === null
  ) {
    return null;
  }

  const axiosError = isAxiosErrorLike(error.cause) ? error.cause : null;
  if (!axiosError) {
    return null;
  }

  const errorData = axiosError.response?.data;

  console.error("Jira API Error (from axios):", {
    status: axiosError.response?.status,
    statusText: axiosError.response?.statusText,
    data: errorData,
  });

  if (!errorData) {
    return null;
  }

  console.error(
    "Full Jira error response:",
    JSON.stringify(errorData, null, 2)
  );

  const extractedMessage = extractJiraErrorMessage(errorData);
  if (extractedMessage) {
    return extractedMessage;
  }

  if (typeof errorData === "object") {
    try {
      const errorStr = JSON.stringify(errorData);
      if (errorStr.length < 2000) {
        return errorStr;
      }
    } catch {
      // ignore
    }
  }

  return null;
};

const extractJiraErrorDetails = (error: unknown): string => {
  const axiosError = extractErrorFromAxiosCause(error);
  if (axiosError) {
    return axiosError;
  }

  if (!isJiraApiError(error)) {
    return getErrorMessage(error);
  }

  const errorData = error.response?.data;
  console.error("Jira API Error Details:", {
    message: error.message,
    name: error.name,
    status: error.response?.status,
    statusText: error.response?.statusText,
    data: errorData,
  });

  if (errorData) {
    console.error(
      "Full Jira error response:",
      JSON.stringify(errorData, null, 2)
    );

    const extractedMessage = extractJiraErrorMessage(errorData);
    if (extractedMessage) {
      return extractedMessage;
    }
  }

  return error.message;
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
      return createJiraError(
        `Failed to create Jira ticket: ${errorDetails}`,
        error,
        isJiraApiError(error) ? { response: error.response?.data } : undefined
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
