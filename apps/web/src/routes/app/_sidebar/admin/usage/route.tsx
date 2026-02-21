import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { Suspense } from "react";
import z from "zod";
import Loader from "@/components/loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

const ALL_ORGS_VALUE = "__all__";

const searchSchema = z.object({
  days: z.number().catch(30),
  org: z.string().optional(),
});

export const Route = createFileRoute("/app/_sidebar/admin/usage")({
  validateSearch: searchSchema,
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
  component: AdminUsageLayout,
});

function TabLink({
  to,
  children,
  isActive,
}: {
  readonly to: string;
  readonly children: React.ReactNode;
  readonly isActive: boolean;
}) {
  const { days, org } = Route.useSearch();
  return (
    <Link
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2 py-1 font-medium text-sm transition-all",
        isActive
          ? "bg-background text-foreground shadow-sm dark:border-input dark:bg-input/30 dark:text-foreground"
          : "text-foreground/60 hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground"
      )}
      search={{ days, org }}
      to={to}
    >
      {children}
    </Link>
  );
}

function AdminUsageLayout() {
  const { days, org } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { pathname } = useLocation();
  const isSessionsActive = pathname.endsWith("/sessions");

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
              navigate({
                search: {
                  days,
                  org: value === ALL_ORGS_VALUE ? undefined : value,
                },
              })
            }
            value={org ?? ALL_ORGS_VALUE}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All organizations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_ORGS_VALUE}>All organizations</SelectItem>
              {organizations.data.map((orgItem) => (
                <SelectItem key={orgItem.id} value={orgItem.id}>
                  {orgItem.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            onValueChange={(value) =>
              navigate({ search: { days: Number(value), org } })
            }
            value={String(days)}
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

      <div className="inline-flex w-fit items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground">
        <TabLink isActive={!isSessionsActive} to="/app/admin/usage">
          Dashboard
        </TabLink>
        <TabLink isActive={isSessionsActive} to="/app/admin/usage/sessions">
          Sessions
        </TabLink>
      </div>

      <div className="mt-4">
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </div>
    </main>
  );
}
