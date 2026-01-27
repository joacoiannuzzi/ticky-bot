/**
 * Standard error types used throughout the application
 */
const ErrorCode = {
  SLACK_API_ERROR: "SLACK_API_ERROR",
  GITHUB_API_ERROR: "GITHUB_API_ERROR",
  JIRA_API_ERROR: "JIRA_API_ERROR",
  AI_API_ERROR: "AI_API_ERROR",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHORIZED: "UNAUTHORIZED",
  UNKNOWN_ERROR: "UNKNOWN_ERROR",
} satisfies Record<string, string>;

type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Application error with structured information
 */
export class AppError extends Error {
  override readonly cause?: unknown;
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown> | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    cause?: unknown,
    details?: Record<string, unknown> | undefined
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.cause = cause;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  /**
   * Create a user-friendly error message
   */
  toUserMessage(): string {
    return this.message;
  }

  /**
   * Create a detailed error message for logging
   */
  toDetailedMessage(): string {
    const baseMsg = `[${this.code}] ${this.message}`;

    const detailsMsg = this.details
      ? `\nDetails: ${JSON.stringify(this.details, null, 2)}`
      : "";

    const causeMsg = this.cause
      ? `\nCause: ${this.cause instanceof Error ? this.cause.message : String(this.cause)}`
      : "";

    return baseMsg + detailsMsg + causeMsg;
  }
}

/**
 * Extract error message from unknown error
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Helper to create specific error types
 */
export const createSlackError = (
  message: string,
  cause?: unknown,
  details?: Record<string, unknown>
) => new AppError(ErrorCode.SLACK_API_ERROR, message, cause, details);

export const createGitHubError = (
  message: string,
  cause?: unknown,
  details?: Record<string, unknown>
) => new AppError(ErrorCode.GITHUB_API_ERROR, message, cause, details);

export const createJiraError = (
  message: string,
  cause?: unknown,
  details?: Record<string, unknown>
) => new AppError(ErrorCode.JIRA_API_ERROR, message, cause, details);
