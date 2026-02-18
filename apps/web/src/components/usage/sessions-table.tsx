import type { UseMutationResult } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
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
  readonly model: string | null;
  readonly provider: string | null;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  readonly costMicrocents: number;
  readonly durationMs: number | null;
  readonly stepCount: number;
  readonly ticketKeys: readonly string[];
  readonly startedAt: Date | null;
}

interface SessionsTableProps {
  readonly sessions: readonly Session[];
  readonly deleteMutation: UseMutationResult<
    { success: boolean },
    Error,
    string
  >;
}

export function SessionsTable({
  sessions,
  deleteMutation,
}: SessionsTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Status</TableHead>
            <TableHead>Model</TableHead>
            <TableHead>Provider</TableHead>
            <TableHead className="text-right">Tokens</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="text-right">Duration</TableHead>
            <TableHead className="text-right">Steps</TableHead>
            <TableHead>Tickets</TableHead>
            <TableHead>Started</TableHead>
            <TableHead className="w-[60px]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => (
            <TableRow key={session.id}>
              <TableCell>
                <SessionStatusBadge status={session.status} />
              </TableCell>
              <TableCell className="font-mono text-xs">
                {session.model ?? "-"}
              </TableCell>
              <TableCell className="text-xs">
                {session.provider ?? "-"}
              </TableCell>
              <TableCell className="text-right">
                <span
                  title={`${session.promptTokens} prompt + ${session.completionTokens} completion`}
                >
                  {formatTokens(session.totalTokens)}
                </span>
              </TableCell>
              <TableCell className="text-right">
                {formatCost(session.costMicrocents)}
              </TableCell>
              <TableCell className="text-right">
                {formatDuration(session.durationMs)}
              </TableCell>
              <TableCell className="text-right">{session.stepCount}</TableCell>
              <TableCell>
                <TicketKeyBadges ticketKeys={session.ticketKeys} />
              </TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {formatDate(session.startedAt)}
              </TableCell>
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
                        onClick={() => deleteMutation.mutate(session.id)}
                        variant="destructive"
                      >
                        {deleteMutation.isPending ? "Deleting…" : "Delete"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
