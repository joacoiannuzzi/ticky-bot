import { Link, useLocation } from "@tanstack/react-router";
import {
  BarChart3,
  Home,
  type LucideIcon,
  Settings,
  Shield,
} from "lucide-react";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import type { FileRouteTypes } from "@/routeTree.gen";

type NavItemUrl = FileRouteTypes["to"];

interface NavItem {
  titleKey: string;
  url: NavItemUrl;
  icon: LucideIcon;
}

const items: NavItem[] = [
  {
    titleKey: "Home",
    url: "/dashboard",
    icon: Home,
  },
  {
    titleKey: "Usage",
    url: "/organization/usage",
    icon: BarChart3,
  },
];

const orgAdminItems: NavItem[] = [
  {
    titleKey: "Configuration",
    url: "/organization/config",
    icon: Settings,
  },
];

const adminItems: NavItem[] = [
  {
    titleKey: "Settings",
    url: "/admin/settings",
    icon: Shield,
  },
];

function NavItems({ navItems }: { readonly navItems: NavItem[] }) {
  const location = useLocation();
  const currentPath = location.pathname;

  return (
    <SidebarMenu className="flex flex-col gap-1">
      {navItems.map((item) => {
        const title = item.titleKey;
        const isActive =
          currentPath === item.url ||
          (item.url !== "/" && currentPath.startsWith(`${item.url}/`));
        return (
          <SidebarMenuItem className="p-0" key={item.titleKey}>
            <SidebarMenuButton
              asChild
              className="p-0"
              isActive={isActive}
              tooltip={title}
            >
              <Link
                className="flex w-full flex-row items-center gap-2 p-2"
                to={item.url}
              >
                <item.icon />
                <span>{title}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function NavMain() {
  const session = authClient.useSession();
  const activeMember = authClient.useActiveMember();
  const isAppAdmin = session.data?.user?.role === "admin";
  const memberRole = activeMember.data?.role;
  const isOrgAdmin = memberRole === "owner" || memberRole === "admin";

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Navigation</SidebarGroupLabel>
        <NavItems navItems={items} />
      </SidebarGroup>
      {isOrgAdmin && (
        <SidebarGroup>
          <SidebarGroupLabel>Organization</SidebarGroupLabel>
          <NavItems navItems={orgAdminItems} />
        </SidebarGroup>
      )}
      {isAppAdmin && (
        <SidebarGroup className="mt-8">
          <SidebarGroupLabel>Admin</SidebarGroupLabel>
          <NavItems navItems={adminItems} />
        </SidebarGroup>
      )}
    </>
  );
}
