export type SessionStatus = "running" | "completed" | "failed" | "cancelled";

export const isSessionStatus = (value: string): value is SessionStatus =>
  value === "running" ||
  value === "completed" ||
  value === "failed" ||
  value === "cancelled";
