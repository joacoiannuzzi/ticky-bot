import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense, useState } from "react";
import Loader from "@/components/loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CostByOrgChart } from "@/components/usage/cost-by-org-chart";
import { DurationTrendChart } from "@/components/usage/duration-trend-chart";
import { ModelDistributionChart } from "@/components/usage/model-distribution-chart";
import { SessionsCard } from "@/components/usage/sessions-card";
import { SessionsOverTimeChart } from "@/components/usage/sessions-over-time-chart";
import { StatusDistributionChart } from "@/components/usage/status-distribution-chart";
import { ToolUsageChart } from "@/components/usage/tool-usage-chart";
import { TopUsersTable } from "@/components/usage/top-users-table";
import { UsageSummaryCards } from "@/components/usage/usage-summary-cards";
import {
  useAdminDeleteSession,
  useSuspenseAdminAnalyticsOverview,
  useSuspenseAdminCostByOrg,
  useSuspenseAdminDurationTrend,
  useSuspenseAdminModelAndToolBreakdown,
  useSuspenseAdminSessions,
  useSuspenseAdminTopUsers,
  useSuspenseAdminUsageSummary,
} from "@/hooks/use-agent-sessions";
import type { SessionStatus } from "@/types/agent-sessions";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/app/_sidebar/admin/usage")({
  loader: ({ context: { queryClient, orpc } }) =>
    Promise.all([
      queryClient.ensureQueryData(
        orpc.admin.listOrganizationsWithMembers.queryOptions()
      ),
      queryClient.ensureQueryData(
        orpc.admin.getUsageSummary.queryOptions({ input: { days: 30 } })
      ),
      queryClient.ensureQueryData(
        orpc.admin.getUsageSessions.queryOptions({
          input: { limit: 50, offset: 0 },
        })
      ),
      queryClient.ensureQueryData(
        orpc.admin.getAnalyticsOverview.queryOptions({ input: { days: 30 } })
      ),
    ]),
  component: AdminUsagePage,
});

const ALL_ORGS_VALUE = "__all__";

function AdminUsageContent({
  orgFilter,
  statusFilter,
  daysFilter,
  onStatusFilterChange,
}: {
  readonly orgFilter: string | undefined;
  readonly statusFilter: SessionStatus | "all";
  readonly daysFilter: number;
  readonly onStatusFilterChange: (value: SessionStatus | "all") => void;
}) {
  const summary = useSuspenseAdminUsageSummary(orgFilter, daysFilter);
  const sessions = useSuspenseAdminSessions(orgFilter, statusFilter);
  const deleteMutation = useAdminDeleteSession(
    orgFilter,
    statusFilter,
    daysFilter
  );
  const analyticsOverview = useSuspenseAdminAnalyticsOverview(
    orgFilter,
    daysFilter
  );
  const adminTopUsers = useSuspenseAdminTopUsers(orgFilter, daysFilter);
  const costByOrg = useSuspenseAdminCostByOrg(daysFilter);
  const modelAndTool = useSuspenseAdminModelAndToolBreakdown(
    orgFilter,
    daysFilter
  );
  const durationTrend = useSuspenseAdminDurationTrend(orgFilter, daysFilter);

  const showOrganization = !orgFilter;

  return (
    <>
      <UsageSummaryCards
        analytics={analyticsOverview.data}
        data={summary.data}
        days={daysFilter}
        isAdmin
      />

      <Tabs className="mb-6" defaultValue="overview">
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

      <SessionsCard
        deleteMutation={deleteMutation}
        isAdmin
        onStatusFilterChange={onStatusFilterChange}
        sessions={sessions.data.sessions}
        showOrganization={showOrganization}
        statusFilter={statusFilter}
        total={sessions.data.total}
      />
    </>
  );
}

function AdminUsagePage() {
  const [orgFilter, setOrgFilter] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "all">(
    "all"
  );
  const [daysFilter, setDaysFilter] = useState(30);

  const organizations = useSuspenseQuery(
    orpc.admin.listOrganizationsWithMembers.queryOptions()
  );

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-bold text-2xl">AI Agent Usage</h1>
          <p className="text-muted-foreground">
            Monitor AI agent sessions, token usage, and costs across all
            organizations
          </p>
        </div>
        <div className="flex gap-2">
          <Select
            onValueChange={(value) =>
              setOrgFilter(value === ALL_ORGS_VALUE ? undefined : value)
            }
            value={orgFilter ?? ALL_ORGS_VALUE}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All organizations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_ORGS_VALUE}>All organizations</SelectItem>
              {organizations.data.map((org) => (
                <SelectItem key={org.id} value={org.id}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
      </div>

      <Suspense fallback={<Loader />}>
        <AdminUsageContent
          daysFilter={daysFilter}
          onStatusFilterChange={setStatusFilter}
          orgFilter={orgFilter}
          statusFilter={statusFilter}
        />
      </Suspense>
    </main>
  );
}
