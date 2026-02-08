import { Link, useLocation } from "@tanstack/react-router";
import {
  BookOpen,
  Home,
  type LucideIcon,
  MessageSquare,
  Settings,
  Shield,
  Workflow,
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
  adminOnly?: boolean;
}

const items: NavItem[] = [
  {
    titleKey: "home",
    url: "/",
    icon: Home,
  },
  {
    titleKey: "todos",
    url: "/todos",
    icon: MessageSquare,
  },
  {
    titleKey: "ai",
    url: "/ai",
    icon: BookOpen,
  },
  {
    titleKey: "dashboard",
    url: "/dashboard",
    icon: Workflow,
  },
  {
    titleKey: "config",
    url: "/organization/config",
    icon: Settings,
  },
  {
    titleKey: "admin",
    url: "/admin/settings",
    icon: Shield,
    adminOnly: true,
  },
];

export function NavMain() {
  const location = useLocation();
  const currentPath = location.pathname;
  const session = authClient.useSession();

  const isAdmin = session.data?.user?.role === "admin";

  const visibleItems = items.filter(
    (item) => !item.adminOnly || (item.adminOnly && isAdmin)
  );

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Navigation</SidebarGroupLabel>
      <SidebarMenu className="flex flex-col gap-1">
        {visibleItems.map((item) => {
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
    </SidebarGroup>
  );
}
