import type { UseMutationResult } from "@tanstack/react-query";
import { BarChart3, Hash } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SessionStatus } from "@/types/agent-sessions";
import { isSessionStatus } from "@/types/agent-sessions";
import { SessionsTable } from "./sessions-table";

interface Session {
  readonly id: string;
  readonly status: string;
  readonly model?: string | null;
  readonly provider?: string | null;
  readonly promptTokens?: number;
  readonly completionTokens?: number;
  readonly totalTokens?: number;
  readonly costMicrocents?: number;
  readonly durationMs: number | null;
  readonly stepCount: number;
  readonly slackUserEmail?: string | null;
  readonly ticketKeys: readonly string[];
  readonly slackChannelId?: string | null;
  readonly slackThreadTs?: string | null;
  readonly startedAt: Date | null;
  readonly organizationId?: string;
  readonly organizationName?: string;
  readonly jiraHost?: string | null;
  readonly slackTeamId?: string | null;
}

interface DeleteMutationPayload {
  readonly sessionId: string;
  readonly organizationId: string;
}

interface SessionsCardProps {
  readonly sessions: readonly Session[];
  readonly total: number;
  readonly statusFilter: SessionStatus | "all";
  readonly onStatusFilterChange: (filter: SessionStatus | "all") => void;
  readonly deleteMutation?: UseMutationResult<
    { success: boolean },
    Error,
    DeleteMutationPayload
  >;
  readonly isAdmin?: boolean;
  readonly showOrganization?: boolean;
  readonly jiraHost?: string | null | undefined;
  readonly slackTeamId?: string | null | undefined;
}

export function SessionsCard({
  sessions,
  total,
  statusFilter,
  onStatusFilterChange,
  deleteMutation,
  isAdmin = false,
  showOrganization = false,
  jiraHost,
  slackTeamId,
}: SessionsCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Sessions
            </CardTitle>
            <CardDescription>{total} total sessions</CardDescription>
          </div>
          <Select
            onValueChange={(value) => {
              const filter = isSessionStatus(value) ? value : "all";
              onStatusFilterChange(filter);
            }}
            value={statusFilter}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="running">Running</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <Hash className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">
              No sessions found. Sessions will appear here when the AI agent is
              used.
            </p>
          </div>
        ) : (
          <SessionsTable
            deleteMutation={deleteMutation}
            isAdmin={isAdmin}
            jiraHost={jiraHost}
            sessions={sessions}
            showOrganization={showOrganization}
            slackTeamId={slackTeamId}
          />
        )}
      </CardContent>
    </Card>
  );
}
