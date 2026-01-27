const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getStatusCode = (error: unknown): number | null => {
  if (isRecord(error)) {
    if ("cause" in error) {
      return getStatusCode(error.cause);
    }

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
