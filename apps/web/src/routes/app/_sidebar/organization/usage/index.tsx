import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DurationTrendChart } from "@/components/usage/duration-trend-chart";
import { SessionsOverTimeChart } from "@/components/usage/sessions-over-time-chart";
import { StatusDistributionChart } from "@/components/usage/status-distribution-chart";
import { TopUsersTable } from "@/components/usage/top-users-table";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useSuspenseAnalyticsOverview,
  useSuspenseDurationTrend,
  useSuspenseTopUsers,
  useSuspenseUsageSummary,
} from "@/hooks/use-agent-sessions";
import { activeMemberQueryOptions } from "@/lib/auth-query-options";

const parentRoute = getRouteApi("/app/_sidebar/organization/usage");

export const Route = createFileRoute("/app/_sidebar/organization/usage/")({
  component: OrgDashboard,
});

function OrgDashboard() {
  const { days } = parentRoute.useSearch();
  const activeMember = useSuspenseQuery(activeMemberQueryOptions());
  const organizationId = activeMember.data?.organizationId;

  if (!organizationId) {
    return null;
  }

  return <OrgDashboardContent days={days} organizationId={organizationId} />;
}

function OrgDashboardContent({
  organizationId,
  days,
}: {
  readonly organizationId: string;
  readonly days: number;
}) {
  const summary = useSuspenseUsageSummary(organizationId, days);
  const analyticsOverview = useSuspenseAnalyticsOverview(organizationId, days);
  const topUsers = useSuspenseTopUsers(organizationId, days);
  const durationTrend = useSuspenseDurationTrend(organizationId, days);

  return (
    <div className="space-y-6">
      <UsageSummaryCards
        analytics={analyticsOverview.data}
        data={summary.data}
        days={days}
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="trends">Trends</TabsTrigger>
        </TabsList>
        <TabsContent className="mt-4" value="overview">
          <div className="grid gap-4 md:grid-cols-2">
            <SessionsOverTimeChart
              data={analyticsOverview.data.sessionsOverTime}
            />
            <StatusDistributionChart
              data={analyticsOverview.data.statusDistribution}
            />
          </div>
        </TabsContent>
        <TabsContent className="mt-4" value="users">
          <TopUsersTable data={topUsers.data.topUsers} />
        </TabsContent>
        <TabsContent className="mt-4" value="trends">
          <DurationTrendChart data={durationTrend.data.durationTrend} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
