import type * as React from "react";
import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { OrganizationSwitcher } from "@/components/organization-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import type { AppMode } from "@/functions/get-app-config";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  appMode: AppMode;
}

export function AppSidebar({ appMode, ...props }: AppSidebarProps) {
  return (
    <Sidebar variant="inset" {...props} className="group">
      <SidebarHeader>
        <OrganizationSwitcher appMode={appMode} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail className="my-4" />
    </Sidebar>
  );
}
