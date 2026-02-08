import { z } from "zod";

// Schemas for different error shapes
const errorWithStatusSchema = z.object({
  status: z.number(),
});

const errorWithResponseSchema = z.object({
  response: z.object({
    status: z.number(),
  }),
});

const errorWithCauseSchema = z.object({
  cause: z.unknown(),
});

const getStatusCode = (error: unknown): number | null => {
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

  // Check for cause (recursive)
  const withCause = errorWithCauseSchema.safeParse(error);
  if (withCause.success) {
    return getStatusCode(withCause.data.cause);
  }

  return null;
};

export const isUnauthorizedError = (error: unknown): boolean =>
  getStatusCode(error) === 401;

export const getFilesReadError = (params: {
  minimumFilesRead?: number;
  getFilesReadCount?: () => number;
}): string | null => {
  const minimumFilesRead = params.minimumFilesRead ?? 0;
  const filesReadCount = params.getFilesReadCount?.() ?? 0;
  if (minimumFilesRead === 0 || filesReadCount >= minimumFilesRead) {
    return null;
  }

  const remainingFiles = minimumFilesRead - filesReadCount;
  return `At least ${minimumFilesRead} files must be read before creating a ticket. ${filesReadCount} file(s) read so far. Use readFiles to read ${remainingFiles} more file(s).`;
};
