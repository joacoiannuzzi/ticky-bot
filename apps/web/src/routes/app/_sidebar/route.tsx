import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppSidebar } from "@/components/app-sidebar";
import Loader from "@/components/loader";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  activeMemberQueryOptions,
  sessionQueryOptions,
} from "@/lib/auth-query-options";

export const Route = createFileRoute("/app/_sidebar")({
  loader: async ({ context: { queryClient, session } }) => {
    if (session) {
      queryClient.setQueryData(sessionQueryOptions().queryKey, session);
    }
    await queryClient.ensureQueryData(activeMemberQueryOptions());
  },
  pendingComponent: () => <Loader />,
  component: SidebarLayout,
});

function SidebarLayout() {
  const { sidebarDefaultOpen, appConfig } = Route.useRouteContext();

  return (
    <SidebarProvider
      className="h-svh overflow-y-hidden"
      defaultOpen={sidebarDefaultOpen}
    >
      <AppSidebar appMode={appConfig.appMode} collapsible="icon" />
      <SidebarInset className="overflow-y-hidden">
        <header className="h-12 w-full px-2">
          <div className="flex h-full items-center gap-2">
            <SidebarTrigger className="" />
            <Separator
              className="my-auto data-[orientation=vertical]:h-6"
              orientation="vertical"
            />
          </div>
          <Separator orientation="horizontal" />
        </header>
        <div className="flex h-full flex-1 flex-col gap-4 overflow-y-hidden p-4 pt-0">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
