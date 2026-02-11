import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  Clock,
  DollarSign,
  Hash,
  Settings,
  Trash2,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { authClient } from "@/lib/auth-client";
import { client, orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute(
  "/_authenticated/_sidebar/organization/usage"
)({
  component: UsagePage,
});

type SessionStatus = "running" | "completed" | "failed" | "cancelled";

const STATUS_BADGE_VARIANTS: Record<
  SessionStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  running: "default",
  completed: "secondary",
  failed: "destructive",
  cancelled: "outline",
};

const formatDuration = (ms: number | null): string => {
  if (ms === null || ms === 0) {
    return "-";
  }
  if (ms < 1000) {
    return `${ms}ms`;
  }
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
};

const formatTokens = (tokens: number): string => {
  if (tokens === 0) {
    return "0";
  }
  if (tokens < 1000) {
    return tokens.toLocaleString();
  }
  if (tokens < 1_000_000) {
    return `${(tokens / 1000).toFixed(1)}K`;
  }
  return `${(tokens / 1_000_000).toFixed(2)}M`;
};

const formatCost = (microcents: number): string => {
  const dollars = microcents / 1_000_000;
  return `$${dollars.toFixed(4)}`;
};

const formatDate = (date: Date | null): string => {
  if (!date) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
};

const isSessionStatus = (value: string): value is SessionStatus =>
  value === "running" ||
  value === "completed" ||
  value === "failed" ||
  value === "cancelled";

function UsagePage() {
  const activeOrgId = authClient.useActiveOrganization().data?.id;
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "all">(
    "all"
  );
  const [daysFilter, setDaysFilter] = useState(30);

  const summary = useQuery({
    ...orpc.agentSessions.getUsageSummary.queryOptions({
      input: {
        organizationId: activeOrgId ?? "",
        days: daysFilter,
      },
    }),
    enabled: Boolean(activeOrgId),
  });

  const sessions = useQuery({
    ...orpc.agentSessions.getSessions.queryOptions({
      input: {
        organizationId: activeOrgId ?? "",
        limit: 50,
        offset: 0,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      },
    }),
    enabled: Boolean(activeOrgId),
  });

  const deleteMutation = useMutation({
    mutationFn: (sessionId: string) =>
      client.agentSessions.deleteSession({
        organizationId: activeOrgId ?? "",
        sessionId,
      }),
    onSuccess: () => {
      toast.success("Session deleted");
      queryClient.invalidateQueries({
        queryKey: orpc.agentSessions.getSessions.queryOptions({
          input: {
            organizationId: activeOrgId ?? "",
            limit: 50,
            offset: 0,
            ...(statusFilter !== "all" ? { status: statusFilter } : {}),
          },
        }).queryKey,
      });
      queryClient.invalidateQueries({
        queryKey: orpc.agentSessions.getUsageSummary.queryOptions({
          input: {
            organizationId: activeOrgId ?? "",
            days: daysFilter,
          },
        }).queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to delete session: ${error.message}`);
    },
  });

  if (!activeOrgId) {
    return (
      <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
        <div className="flex flex-col items-center justify-center py-12">
          <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="mb-2 font-semibold text-lg">
            No Organization Selected
          </h2>
          <p className="text-center text-muted-foreground">
            Please select an organization from the sidebar to view usage data.
          </p>
        </div>
      </main>
    );
  }

  const summaryData = summary.data;
  const isLoading = summary.isLoading || sessions.isLoading;

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-bold text-2xl">AI Agent Usage</h1>
          <p className="text-muted-foreground">
            Monitor AI agent sessions, token usage, and costs
          </p>
        </div>
        <Select
          onValueChange={(value) => setDaysFilter(Number(value))}
          value={String(daysFilter)}
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
            <SelectItem value="365">Last year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-sm">
                  Total Sessions
                </CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="font-bold text-2xl">
                  {summaryData?.totalSessions ?? 0}
                </div>
                <p className="text-muted-foreground text-xs">
                  {summaryData?.completedSessions ?? 0} completed,{" "}
                  {summaryData?.failedSessions ?? 0} failed
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-sm">
                  Total Tokens
                </CardTitle>
                <Zap className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="font-bold text-2xl">
                  {formatTokens(summaryData?.totalTokens ?? 0)}
                </div>
                <p className="text-muted-foreground text-xs">
                  {formatTokens(summaryData?.totalPromptTokens ?? 0)} prompt +{" "}
                  {formatTokens(summaryData?.totalCompletionTokens ?? 0)}{" "}
                  completion
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-sm">
                  Estimated Cost
                </CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="font-bold text-2xl">
                  {formatCost(summaryData?.totalCostMicrocents ?? 0)}
                </div>
                <p className="text-muted-foreground text-xs">
                  Last {daysFilter} days
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-sm">
                  Avg Duration
                </CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="font-bold text-2xl">
                  {formatDuration(summaryData?.avgDurationMs ?? 0)}
                </div>
                <p className="text-muted-foreground text-xs">
                  {summaryData?.totalSteps ?? 0} total steps
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5" />
                    Sessions
                  </CardTitle>
                  <CardDescription>
                    {sessions.data?.total ?? 0} total sessions
                  </CardDescription>
                </div>
                <Select
                  onValueChange={(value) => {
                    const filter = isSessionStatus(value) ? value : "all";
                    setStatusFilter(filter);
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
              {sessions.data?.sessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Hash className="mb-4 h-12 w-12 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    No sessions found. Sessions will appear here when the AI
                    agent is used.
                  </p>
                </div>
              ) : (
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
                      {sessions.data?.sessions.map((session) => (
                        <TableRow key={session.id}>
                          <TableCell>
                            <Badge
                              variant={
                                isSessionStatus(session.status)
                                  ? STATUS_BADGE_VARIANTS[session.status]
                                  : "outline"
                              }
                            >
                              {session.status}
                            </Badge>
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
                          <TableCell className="text-right">
                            {session.stepCount}
                          </TableCell>
                          <TableCell>
                            {session.ticketKeys.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {session.ticketKeys.map((key: string) => (
                                  <Badge key={key} variant="secondary">
                                    {key}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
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
                                  <AlertDialogTitle>
                                    Delete session
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to delete this
                                    session? This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      deleteMutation.mutate(session.id)
                                    }
                                    variant="destructive"
                                  >
                                    {deleteMutation.isPending
                                      ? "Deleting…"
                                      : "Delete"}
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
              )}
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
