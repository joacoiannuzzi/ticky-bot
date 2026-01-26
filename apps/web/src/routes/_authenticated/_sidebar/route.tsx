import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppSidebar } from "@/components/app-sidebar";
import Loader from "@/components/loader";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

export const Route = createFileRoute("/_authenticated/_sidebar")({
  pendingComponent: () => <Loader />,
  component: SidebarLayout,
});

function SidebarLayout() {
  const { sidebarState } = Route.useRouteContext();

  return (
    <SidebarProvider
      className="h-full overflow-y-hidden"
      defaultOpen={sidebarState}
    >
      <AppSidebar collapsible="icon" />
      <SidebarInset className="overflow-y-hidden">
        <header className="flex h-16 shrink-0 items-center gap-2">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              className="mr-2 data-[orientation=vertical]:h-4"
              orientation="vertical"
            />
          </div>
        </header>
        <div className="flex h-full flex-1 flex-col gap-4 overflow-y-hidden p-4 pt-0">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
