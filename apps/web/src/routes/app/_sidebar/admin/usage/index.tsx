import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CostByOrgChart } from "@/components/usage/cost-by-org-chart";
import { DurationTrendChart } from "@/components/usage/duration-trend-chart";
import { ModelDistributionChart } from "@/components/usage/model-distribution-chart";
import { SessionsOverTimeChart } from "@/components/usage/sessions-over-time-chart";
import { StatusDistributionChart } from "@/components/usage/status-distribution-chart";
import { ToolUsageChart } from "@/components/usage/tool-usage-chart";
import { TopUsersTable } from "@/components/usage/top-users-table";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useSuspenseAdminAnalyticsOverview,
  useSuspenseAdminCostByOrg,
  useSuspenseAdminDurationTrend,
  useSuspenseAdminModelAndToolBreakdown,
  useSuspenseAdminTopUsers,
  useSuspenseAdminUsageSummary,
} from "@/hooks/use-agent-sessions";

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
