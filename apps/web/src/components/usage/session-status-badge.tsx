import { match } from "ts-pattern";
import { Badge } from "@/components/ui/badge";
import type { SessionStatus } from "@/types/agent-sessions";
import { isSessionStatus } from "@/types/agent-sessions";

const getStatusClassName = (status: SessionStatus): string =>
  match(status)
    .with(
      "completed",
      () =>
        "border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
    )
    .with(
      "running",
      () =>
        "border-transparent bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
    )
    .with(
      "failed",
      () =>
        "border-transparent bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
    )
    .with(
      "cancelled",
      () =>
        "border-transparent bg-gray-100 text-gray-600 dark:bg-gray-800/40 dark:text-gray-400"
    )
    .exhaustive();

interface SessionStatusBadgeProps {
  readonly status: string;
}

export function SessionStatusBadge({ status }: SessionStatusBadgeProps) {
  const className = isSessionStatus(status)
    ? getStatusClassName(status)
    : undefined;

  return (
    <Badge className={className} variant="outline">
      {status}
    </Badge>
  );
}
