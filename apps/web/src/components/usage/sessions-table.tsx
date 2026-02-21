import type { UseMutationResult } from "@tanstack/react-query";
import { MessageSquare, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCost,
  formatDate,
  formatDuration,
  formatTokens,
} from "@/utils/format";
import { SessionStatusBadge } from "./session-status-badge";
import { TicketKeyBadges } from "./ticket-key-badges";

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

interface SessionsTableProps {
  readonly sessions: readonly Session[];
  readonly deleteMutation?:
    | UseMutationResult<{ success: boolean }, Error, DeleteMutationPayload>
    | undefined;
  readonly isAdmin?: boolean;
  readonly showOrganization?: boolean;
  readonly jiraHost?: string | null | undefined;
  readonly slackTeamId?: string | null | undefined;
}

function buildSlackThreadUrl(
  slackTeamId: string,
  slackChannelId: string,
  slackThreadTs: string
): string {
  const tsNoDot = slackThreadTs.replace(".", "");
  return `https://app.slack.com/client/${slackTeamId}/${slackChannelId}/thread/${slackChannelId}-${tsNoDot}`;
}

function SlackThreadLink({
  slackTeamId,
  slackChannelId,
  slackThreadTs,
}: {
  readonly slackTeamId?: string | null | undefined;
  readonly slackChannelId?: string | null | undefined;
  readonly slackThreadTs?: string | null | undefined;
}) {
  if (!(slackTeamId && slackChannelId && slackThreadTs)) {
    return <span className="text-muted-foreground">-</span>;
  }

  return (
    <a
      className="inline-flex text-muted-foreground transition-colors hover:text-foreground"
      href={buildSlackThreadUrl(slackTeamId, slackChannelId, slackThreadTs)}
      rel="noopener noreferrer"
      target="_blank"
      title="Open Slack thread"
    >
      <MessageSquare className="h-4 w-4" />
    </a>
  );
}

export function SessionsTable({
  sessions,
  deleteMutation,
  isAdmin = false,
  showOrganization = false,
  jiraHost,
  slackTeamId,
}: SessionsTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Status</TableHead>
            <TableHead>User</TableHead>
            {showOrganization && <TableHead>Organization</TableHead>}
            {isAdmin && <TableHead>Model</TableHead>}
            {isAdmin && <TableHead>Provider</TableHead>}
            {isAdmin && <TableHead className="text-right">Tokens</TableHead>}
            {isAdmin && <TableHead className="text-right">Cost</TableHead>}
            <TableHead className="text-right">Duration</TableHead>
            {isAdmin && <TableHead className="text-right">Steps</TableHead>}
            <TableHead>Tickets</TableHead>
            <TableHead className="w-[50px]">Thread</TableHead>
            <TableHead>Started</TableHead>
            {isAdmin && deleteMutation && <TableHead className="w-[60px]" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => {
            const teamId = session.slackTeamId ?? slackTeamId;
            const resolvedJiraHost = session.jiraHost ?? jiraHost;

            return (
              <TableRow key={session.id}>
                <TableCell>
                  <SessionStatusBadge status={session.status} />
                </TableCell>
                <TableCell className="text-xs">
                  {session.slackUserEmail ?? "-"}
                </TableCell>
                {showOrganization && (
                  <TableCell className="text-xs">
                    {session.organizationName ?? "-"}
                  </TableCell>
                )}
                {isAdmin && (
                  <TableCell className="font-mono text-xs">
                    {session.model ?? "-"}
                  </TableCell>
                )}
                {isAdmin && (
                  <TableCell className="text-xs">
                    {session.provider ?? "-"}
                  </TableCell>
                )}
                {isAdmin && (
                  <TableCell className="text-right">
                    <span
                      title={`${session.promptTokens ?? 0} prompt + ${session.completionTokens ?? 0} completion`}
                    >
                      {formatTokens(session.totalTokens ?? 0)}
                    </span>
                  </TableCell>
                )}
                {isAdmin && (
                  <TableCell className="text-right">
                    {formatCost(session.costMicrocents ?? 0)}
                  </TableCell>
                )}
                <TableCell className="text-right">
                  {formatDuration(session.durationMs)}
                </TableCell>
                {isAdmin && (
                  <TableCell className="text-right">
                    {session.stepCount}
                  </TableCell>
                )}
                <TableCell>
                  <TicketKeyBadges
                    jiraHost={resolvedJiraHost}
                    ticketKeys={session.ticketKeys}
                  />
                </TableCell>
                <TableCell>
                  <SlackThreadLink
                    slackChannelId={session.slackChannelId}
                    slackTeamId={teamId}
                    slackThreadTs={session.slackThreadTs}
                  />
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {formatDate(session.startedAt)}
                </TableCell>
                {isAdmin && deleteMutation && (
                  <TableCell>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          aria-label="Delete session"
                          size="icon"
                          variant="ghost"
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete session</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete this session? This
                            action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            disabled={deleteMutation.isPending}
                            onClick={() =>
                              deleteMutation.mutate({
                                sessionId: session.id,
                                organizationId: session.organizationId ?? "",
                              })
                            }
                            variant="destructive"
                          >
                            {deleteMutation.isPending ? "Deleting…" : "Delete"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
