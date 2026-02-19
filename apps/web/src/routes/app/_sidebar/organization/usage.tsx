import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DurationTrendChart } from "@/components/usage/duration-trend-chart";
import { NoOrganization } from "@/components/usage/no-organization";
import { SessionsCard } from "@/components/usage/sessions-card";
import { SessionsOverTimeChart } from "@/components/usage/sessions-over-time-chart";
import { StatusDistributionChart } from "@/components/usage/status-distribution-chart";
import { TopUsersTable } from "@/components/usage/top-users-table";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useAnalyticsOverview,
  useDurationTrend,
  useSessions,
  useTopUsers,
  useUsageSummary,
} from "@/hooks/use-agent-sessions";
import { authClient } from "@/lib/auth-client";
import type { SessionStatus } from "@/types/agent-sessions";

export const Route = createFileRoute("/app/_sidebar/organization/usage")({
  component: UsagePage,
});

function UsagePage() {
  const activeOrgId = authClient.useActiveOrganization().data?.id;
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "all">(
    "all"
  );
  const [daysFilter, setDaysFilter] = useState(30);

  const summary = useUsageSummary(activeOrgId, daysFilter);
  const sessions = useSessions(activeOrgId, statusFilter);
  const analyticsOverview = useAnalyticsOverview(activeOrgId, daysFilter);
  const topUsers = useTopUsers(activeOrgId, daysFilter);
  const durationTrend = useDurationTrend(activeOrgId, daysFilter);

  if (!activeOrgId) {
    return <NoOrganization />;
  }

  const isLoading = summary.isLoading || sessions.isLoading;

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-bold text-2xl">AI Agent Usage</h1>
          <p className="text-muted-foreground">
            Monitor AI agent sessions and activity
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
          <UsageSummaryCards
            analytics={analyticsOverview.data}
            data={summary.data}
            days={daysFilter}
          />

          <Tabs className="mb-6" defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="users">Users</TabsTrigger>
              <TabsTrigger value="trends">Trends</TabsTrigger>
            </TabsList>
            <TabsContent className="mt-4" value="overview">
              <div className="grid gap-4 md:grid-cols-2">
                <SessionsOverTimeChart
                  data={analyticsOverview.data?.sessionsOverTime}
                />
                <StatusDistributionChart
                  data={analyticsOverview.data?.statusDistribution}
                />
              </div>
            </TabsContent>
            <TabsContent className="mt-4" value="users">
              <TopUsersTable data={topUsers.data?.topUsers} />
            </TabsContent>
            <TabsContent className="mt-4" value="trends">
              <DurationTrendChart data={durationTrend.data?.durationTrend} />
            </TabsContent>
          </Tabs>

          <SessionsCard
            jiraHost={sessions.data?.jiraHost}
            onStatusFilterChange={setStatusFilter}
            sessions={sessions.data?.sessions ?? []}
            slackTeamId={sessions.data?.slackTeamId}
            statusFilter={statusFilter}
            total={sessions.data?.total ?? 0}
          />
        </>
      )}
    </main>
  );
}
