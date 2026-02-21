import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { lazy } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useSuspenseAnalyticsOverview,
  useSuspenseDurationTrend,
  useSuspenseTopUsers,
  useSuspenseUsageSummary,
} from "@/hooks/use-agent-sessions";
import { activeMemberQueryOptions } from "@/lib/auth-query-options";

const SessionsOverTimeChart = lazy(() =>
  import("@/components/usage/sessions-over-time-chart").then((m) => ({
    default: m.SessionsOverTimeChart,
  }))
);
const StatusDistributionChart = lazy(() =>
  import("@/components/usage/status-distribution-chart").then((m) => ({
    default: m.StatusDistributionChart,
  }))
);
const TopUsersTable = lazy(() =>
  import("@/components/usage/top-users-table").then((m) => ({
    default: m.TopUsersTable,
  }))
);
const DurationTrendChart = lazy(() =>
  import("@/components/usage/duration-trend-chart").then((m) => ({
    default: m.DurationTrendChart,
  }))
);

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
