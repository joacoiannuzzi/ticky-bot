import { UserButton } from "@daveyplate/better-auth-ui";
import { ClientOnly } from "@tanstack/react-router";
import { ThemeToggle, ThemeToggleSkeleton } from "@/components/theme-toggle";
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

export function NavUser() {
  const { open } = useSidebar();
  return (
    <SidebarMenu className="space-y-4">
      <SidebarMenuItem className="flex w-full justify-center">
        <ClientOnly fallback={<ThemeToggleSkeleton />}>
          <ThemeToggle />
        </ClientOnly>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <UserButton
          align="start"
          className="w-full"
          size={open ? "default" : "icon"}
          variant="ghost"
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
