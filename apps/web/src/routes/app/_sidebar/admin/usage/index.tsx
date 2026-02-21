import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { lazy } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useSuspenseAdminAnalyticsOverview,
  useSuspenseAdminCostByOrg,
  useSuspenseAdminDurationTrend,
  useSuspenseAdminModelAndToolBreakdown,
  useSuspenseAdminTopUsers,
  useSuspenseAdminUsageSummary,
} from "@/hooks/use-agent-sessions";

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
const CostByOrgChart = lazy(() =>
  import("@/components/usage/cost-by-org-chart").then((m) => ({
    default: m.CostByOrgChart,
  }))
);
const ModelDistributionChart = lazy(() =>
  import("@/components/usage/model-distribution-chart").then((m) => ({
    default: m.ModelDistributionChart,
  }))
);
const ToolUsageChart = lazy(() =>
  import("@/components/usage/tool-usage-chart").then((m) => ({
    default: m.ToolUsageChart,
  }))
);

const parentRoute = getRouteApi("/app/_sidebar/admin/usage");

export const Route = createFileRoute("/app/_sidebar/admin/usage/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const { days, org } = parentRoute.useSearch();

  return <AdminDashboardContent days={days} orgFilter={org} />;
}

function AdminDashboardContent({
  orgFilter,
  days,
}: {
  readonly orgFilter: string | undefined;
  readonly days: number;
}) {
  const summary = useSuspenseAdminUsageSummary(orgFilter, days);
  const analyticsOverview = useSuspenseAdminAnalyticsOverview(orgFilter, days);
  const adminTopUsers = useSuspenseAdminTopUsers(orgFilter, days);
  const costByOrg = useSuspenseAdminCostByOrg(days);
  const modelAndTool = useSuspenseAdminModelAndToolBreakdown(orgFilter, days);
  const durationTrend = useSuspenseAdminDurationTrend(orgFilter, days);

  return (
    <div className="space-y-6">
      <UsageSummaryCards
        analytics={analyticsOverview.data}
        data={summary.data}
        days={days}
        isAdmin
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="cost-models">Cost & Models</TabsTrigger>
          <TabsTrigger value="tools">Tools</TabsTrigger>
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
          <TopUsersTable data={adminTopUsers.data.topUsers} />
        </TabsContent>
        <TabsContent className="mt-4" value="cost-models">
          <div className="grid gap-4 md:grid-cols-2">
            <CostByOrgChart data={costByOrg.data.costByOrg} />
            <ModelDistributionChart
              data={modelAndTool.data.modelDistribution}
            />
          </div>
        </TabsContent>
        <TabsContent className="mt-4" value="tools">
          <ToolUsageChart data={modelAndTool.data.toolUsage} />
        </TabsContent>
        <TabsContent className="mt-4" value="trends">
          <DurationTrendChart data={durationTrend.data.durationTrend} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
