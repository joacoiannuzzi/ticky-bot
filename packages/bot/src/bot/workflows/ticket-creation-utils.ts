import {
  type AppError,
  createSlackError,
  getStatusCode as getAppErrorStatusCode,
  isAppError,
} from "@bot/utils/errors";
import type { AppMentionEvent } from "@slack/web-api";
import { err, ok, type Result } from "neverthrow";
import { z } from "zod";

export const getTeamIdFromEvent = (
  event: AppMentionEvent
): Result<string, AppError> => {
  const teamId = event.team;
  if (!teamId) {
    return err(createSlackError("Missing Slack team id for request"));
  }
  return ok(teamId);
};

// Schemas for different error shapes
const errorWithStatusSchema = z.object({
  status: z.number(),
});

const errorWithResponseSchema = z.object({
  response: z.object({
    status: z.number(),
  }),
});

const getStatusCode = (error: unknown): number | null => {
  // Handle AppError specially - use type guard and utility
  if (isAppError(error)) {
    const statusFromAppError = getAppErrorStatusCode(error);
    if (statusFromAppError !== undefined) {
      return statusFromAppError;
    }
    // Check cause if present
    if (error.cause !== undefined) {
      return getStatusCode(error.cause);
    }
  }

  // Check for direct status
  const directStatus = errorWithStatusSchema.safeParse(error);
  if (directStatus.success) {
    return directStatus.data.status;
  }

  // Check for response.status
  const responseStatus = errorWithResponseSchema.safeParse(error);
  if (responseStatus.success) {
    return responseStatus.data.response.status;
  }

  return null;
};

export const isUnauthorizedError = (error: unknown): boolean =>
  getStatusCode(error) === 401;
