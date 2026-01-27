import { stringArraySchema } from "./types";

export const parseStringArray = (value: string, label: string): string[] => {
  const parsed = (() => {
    try {
      return JSON.parse(value);
    } catch (error) {
      console.error(`Failed to parse ${label}`, error);
      return null;
    }
  })();

  const result = stringArraySchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Invalid ${label} value in database`);
  }
  return result.data;
};
