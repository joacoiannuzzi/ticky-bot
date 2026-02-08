import { OrganizationSwitcher as BetterAuthOrganizationSwitcher } from "@daveyplate/better-auth-ui";
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

export function OrganizationSwitcher() {
  const { open } = useSidebar();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <BetterAuthOrganizationSwitcher
          align="start"
          className="w-full"
          // hidePersonal
          hidePersonal
          size={open ? "default" : "icon"}
          variant="ghost"
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
