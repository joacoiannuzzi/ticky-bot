import { err, ok, Result } from "neverthrow";
import { stringArraySchema } from "./types";

const safeJsonParse = (value: string): Result<unknown, Error> =>
  Result.fromThrowable(
    (): unknown => JSON.parse(value),
    (error) => (error instanceof Error ? error : new Error("JSON parse failed"))
  )();

export const parseStringArray = (
  value: string,
  label: string
): Result<string[], Error> => {
  const parseResult = safeJsonParse(value);

  if (parseResult.isErr()) {
    console.error(`Failed to parse ${label}`, parseResult.error);
  }

  const parsed = parseResult.isOk() ? parseResult.value : null;
  const zodResult = stringArraySchema.safeParse(parsed);

  if (!zodResult.success) {
    return err(new Error(`Invalid ${label} value in database`));
  }

  return ok(zodResult.data);
};
