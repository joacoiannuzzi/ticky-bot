import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import {
  BarChart3,
  type LucideIcon,
  Plug,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  activeMemberQueryOptions,
  sessionQueryOptions,
} from "@/lib/auth-query-options";
import type { FileRouteTypes } from "@/routeTree.gen";

type NavItemUrl = FileRouteTypes["to"];

interface NavItem {
  titleKey: string;
  url: NavItemUrl;
  hash?: string;
  icon: LucideIcon;
}

const items: NavItem[] = [
  {
    titleKey: "Integrations",
    url: "/app/integrations",
    icon: Plug,
  },
];

const orgItems: NavItem[] = [
  {
    titleKey: "Usage",
    url: "/app/organization/usage",
    icon: BarChart3,
  },
];

const orgAdminItems: NavItem[] = [
  {
    titleKey: "Members",
    url: "/app/organization/members",
    icon: Users,
  },
  {
    titleKey: "Configuration",
    url: "/app/organization/config",
    icon: Settings,
  },
];

const adminItems: NavItem[] = [
  {
    titleKey: "Usage",
    url: "/app/admin/usage",
    icon: BarChart3,
  },
  {
    titleKey: "Settings",
    url: "/app/admin/settings",
    icon: Shield,
  },
  {
    titleKey: "Users & Orgs",
    url: "/app/admin/directory",
    icon: Users,
  },
];

function NavItems({ navItems }: { readonly navItems: NavItem[] }) {
  const location = useLocation();
  const currentPath = location.pathname;
  const currentHash = location.hash;

  return (
    <SidebarMenu className="flex flex-col gap-1">
      {navItems.map((item) => {
        const title = item.titleKey;
        const pathMatches =
          currentPath === item.url ||
          (item.url !== "/" && currentPath.startsWith(`${item.url}/`));
        const hashMatches = item.hash ? currentHash === `#${item.hash}` : true;
        const isActive = pathMatches && hashMatches;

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
                {...(item.hash ? { hash: item.hash } : {})}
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
  const session = useSuspenseQuery(sessionQueryOptions());
  const activeMember = useSuspenseQuery(activeMemberQueryOptions());
  const isAppAdmin = session.data?.user?.role === "admin";
  const memberRole = activeMember.data?.role;
  const isOrgMember = Boolean(activeMember.data);
  const isOrgAdmin = memberRole === "owner" || memberRole === "admin";

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Navigation</SidebarGroupLabel>
        <NavItems navItems={items} />
      </SidebarGroup>
      {isOrgMember && (
        <SidebarGroup>
          <SidebarGroupLabel>Organization</SidebarGroupLabel>
          <NavItems
            navItems={isOrgAdmin ? [...orgItems, ...orgAdminItems] : orgItems}
          />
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
