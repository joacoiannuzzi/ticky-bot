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
import { NoOrganization } from "@/components/usage/no-organization";
import { getActiveMember } from "@/functions/get-active-member";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  days: z.number().catch(30),
});

export const Route = createFileRoute("/app/_sidebar/organization/usage")({
  validateSearch: searchSchema,
  loader: () => getActiveMember(),
  component: UsageLayout,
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
  const { days } = Route.useSearch();
  return (
    <Link
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2 py-1 font-medium text-sm transition-all",
        isActive
          ? "bg-background text-foreground shadow-sm dark:border-input dark:bg-input/30 dark:text-foreground"
          : "text-foreground/60 hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground"
      )}
      search={{ days }}
      to={to}
    >
      {children}
    </Link>
  );
}

function UsageLayout() {
  const activeMember = Route.useLoaderData();
  const activeOrgId = activeMember?.organizationId ?? null;
  const { days } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { pathname } = useLocation();
  const isSessionsActive = pathname.endsWith("/sessions");

  if (!activeOrgId) {
    return <NoOrganization />;
  }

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
          onValueChange={(value) =>
            navigate({ search: { days: Number(value) } })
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

      <div className="inline-flex w-fit items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground">
        <TabLink isActive={!isSessionsActive} to="/app/organization/usage">
          Dashboard
        </TabLink>
        <TabLink
          isActive={isSessionsActive}
          to="/app/organization/usage/sessions"
        >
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
