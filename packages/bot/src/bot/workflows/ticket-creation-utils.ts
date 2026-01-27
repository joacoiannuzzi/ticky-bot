import { AppError } from "@bot/utils/errors";
import type { AppMentionEvent } from "@slack/web-api";

export const getTeamIdFromEvent = (event: AppMentionEvent): string => {
  const teamId = event.team;
  if (!teamId) {
    throw new Error("Missing Slack team id for request");
  }
  return teamId;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getStatusCode = (error: unknown): number | null => {
  if (error instanceof AppError) {
    return getStatusCode(error.cause);
  }

  if (isRecord(error)) {
    if (typeof error.status === "number") {
      return error.status;
    }

    if (isRecord(error.response) && typeof error.response.status === "number") {
      return error.response.status;
    }
  }

  return null;
};

export const isUnauthorizedError = (error: unknown): boolean =>
  getStatusCode(error) === 401;
