/**
 * Typed error system using discriminated unions.
 * Each error type has its own strongly-typed fields.
 */

import { match, P } from "ts-pattern";

// ============================================================================
// Base Error Shape
// ============================================================================

interface BaseAppError {
  readonly _tag: string;
  readonly message: string;
  readonly cause?: Error;
}

// ============================================================================
// Specific Error Types
// ============================================================================

export interface SlackApiError extends BaseAppError {
  readonly _tag: "SlackApiError";
}

export interface GitHubApiError extends BaseAppError {
  readonly _tag: "GitHubApiError";
  readonly statusCode?: number;
}

export interface JiraApiError extends BaseAppError {
  readonly _tag: "JiraApiError";
  readonly statusCode?: number;
  readonly errors?: readonly string[];
}

export interface ConfigError extends BaseAppError {
  readonly _tag: "ConfigError";
  readonly field?: string;
}

export interface ValidationError extends BaseAppError {
  readonly _tag: "ValidationError";
  readonly field?: string;
  readonly expected?: string;
}

export interface NotFoundError extends BaseAppError {
  readonly _tag: "NotFoundError";
  readonly resource?: string;
}

export interface UnauthorizedError extends BaseAppError {
  readonly _tag: "UnauthorizedError";
  readonly statusCode: 401;
}

// ============================================================================
// Union Type
// ============================================================================

export type AppError =
  | SlackApiError
  | GitHubApiError
  | JiraApiError
  | ConfigError
  | ValidationError
  | NotFoundError
  | UnauthorizedError;

// ============================================================================
// Type Guards
// ============================================================================

export const isSlackApiError = (error: AppError): error is SlackApiError =>
  error._tag === "SlackApiError";

export const isGitHubApiError = (error: AppError): error is GitHubApiError =>
  error._tag === "GitHubApiError";

export const isJiraApiError = (error: AppError): error is JiraApiError =>
  error._tag === "JiraApiError";

export const isConfigError = (error: AppError): error is ConfigError =>
  error._tag === "ConfigError";

export const isValidationError = (error: AppError): error is ValidationError =>
  error._tag === "ValidationError";

export const isNotFoundError = (error: AppError): error is NotFoundError =>
  error._tag === "NotFoundError";

export const isUnauthorizedError = (
  error: AppError
): error is UnauthorizedError => error._tag === "UnauthorizedError";

/**
 * Check if an unknown value is an AppError
 */
export const isAppError = (error: unknown): error is AppError =>
  error !== null &&
  typeof error === "object" &&
  "_tag" in error &&
  typeof error._tag === "string" &&
  "message" in error &&
  typeof error.message === "string";

// ============================================================================
// Error Constructors
// ============================================================================

const wrapCause = (cause: unknown): Error | undefined => {
  if (cause === undefined) {
    return undefined;
  }
  if (cause instanceof Error) {
    return cause;
  }
  return new Error(String(cause));
};

export const createSlackError = (
  message: string,
  cause?: unknown
): SlackApiError => {
  const wrappedCause = wrapCause(cause);
  return wrappedCause
    ? { _tag: "SlackApiError", message, cause: wrappedCause }
    : { _tag: "SlackApiError", message };
};

export const createGitHubError = (
  message: string,
  cause?: unknown,
  statusCode?: number
): GitHubApiError => {
  const wrappedCause = wrapCause(cause);
  const base: GitHubApiError = { _tag: "GitHubApiError", message };
  return {
    ...base,
    ...(wrappedCause ? { cause: wrappedCause } : {}),
    ...(statusCode !== undefined ? { statusCode } : {}),
  };
};

export const createJiraError = (
  message: string,
  cause?: unknown,
  options?: { statusCode?: number; errors?: readonly string[] }
): JiraApiError => {
  const wrappedCause = wrapCause(cause);
  const base: JiraApiError = { _tag: "JiraApiError", message };
  return {
    ...base,
    ...(wrappedCause ? { cause: wrappedCause } : {}),
    ...(options?.statusCode !== undefined
      ? { statusCode: options.statusCode }
      : {}),
    ...(options?.errors ? { errors: options.errors } : {}),
  };
};

export const createConfigError = (
  message: string,
  cause?: unknown,
  field?: string
): ConfigError => {
  const wrappedCause = wrapCause(cause);
  const base: ConfigError = { _tag: "ConfigError", message };
  return {
    ...base,
    ...(wrappedCause ? { cause: wrappedCause } : {}),
    ...(field ? { field } : {}),
  };
};

export const createValidationError = (
  message: string,
  options?: { field?: string; expected?: string }
): ValidationError => {
  const base: ValidationError = { _tag: "ValidationError", message };
  return {
    ...base,
    ...(options?.field ? { field: options.field } : {}),
    ...(options?.expected ? { expected: options.expected } : {}),
  };
};

export const createNotFoundError = (
  message: string,
  resource?: string
): NotFoundError => {
  const base: NotFoundError = { _tag: "NotFoundError", message };
  return {
    ...base,
    ...(resource ? { resource } : {}),
  };
};

export const createUnauthorizedError = (
  message: string,
  cause?: unknown
): UnauthorizedError => {
  const wrappedCause = wrapCause(cause);
  return wrappedCause
    ? {
        _tag: "UnauthorizedError",
        message,
        cause: wrappedCause,
        statusCode: 401,
      }
    : { _tag: "UnauthorizedError", message, statusCode: 401 };
};

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Extract error message from unknown error
 */
export const getErrorMessage = (error: unknown): string => {
  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

/**
 * Get status code from an API error (if available)
 */
export const getStatusCode = (error: AppError): number | undefined =>
  match(error)
    .with({ _tag: "GitHubApiError" }, (e) => e.statusCode)
    .with({ _tag: "JiraApiError" }, (e) => e.statusCode)
    .with({ _tag: "UnauthorizedError" }, (e) => e.statusCode)
    .otherwise(() => undefined);

/**
 * Create a detailed error message for logging
 */
export const toDetailedMessage = (error: AppError): string => {
  const basePart = `[${error._tag}] ${error.message}`;

  const statusPart = match(getStatusCode(error))
    .with(P.number, (code) => `Status: ${code}`)
    .otherwise(() => undefined);

  const errorsPart = match(error)
    .with(
      { _tag: "JiraApiError", errors: P.when((e) => e && e.length > 0) },
      (e) => `Errors: ${e.errors?.join(", ")}`
    )
    .otherwise(() => undefined);

  const causePart = error.cause ? `Cause: ${error.cause.message}` : undefined;

  return [basePart, statusPart, errorsPart, causePart]
    .filter((part): part is string => part !== undefined)
    .join("\n");
};

/**
 * Create a user-friendly error message
 */
export const toUserMessage = (error: AppError): string => error.message;
