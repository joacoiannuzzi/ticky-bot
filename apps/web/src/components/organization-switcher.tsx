import { OrganizationSwitcher as BetterAuthOrganizationSwitcher } from "@daveyplate/better-auth-ui";
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { AppMode } from "@/functions/get-app-config";

export function OrganizationSwitcher({ appMode }: { appMode: AppMode }) {
  const { open } = useSidebar();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <BetterAuthOrganizationSwitcher
          align="start"
          className="w-full"
          hideCreate={appMode === "standalone"}
          hidePersonal
          size={open ? "default" : "icon"}
          variant="ghost"
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
