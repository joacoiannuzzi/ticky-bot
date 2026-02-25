import {
  AccountSettingsCards,
  AccountView,
  AuthUIContext,
  SecuritySettingsCards,
  UserInvitationsCard,
} from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useContext, useMemo } from "react";

import { OrganizationsCard } from "@/components/organizations-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/_sidebar/account/$accountView")({
  component: RouteComponent,
});

const navItems = [
  { view: "settings", label: "ACCOUNT" },
  { view: "security", label: "SECURITY" },
  { view: "organizations", label: "ORGANIZATIONS" },
] as const;

function RouteComponent() {
  const { accountView } = Route.useParams();
  const { appConfig } = Route.useRouteContext();

  if (appConfig.appMode === "standalone") {
    return (
      <main className="container mx-auto mt-6 h-full space-y-5 overflow-y-scroll px-6">
        <AccountSettingsCards />
        <SecuritySettingsCards />
      </main>
    );
  }

  if (accountView === "organizations") {
    return (
      <main className="container mx-auto h-full overflow-y-scroll pt-4">
        <OrganizationsView currentView={accountView} />
      </main>
    );
  }

  return (
    <main className="container mx-auto h-full overflow-y-scroll pt-4">
      <AccountView pathname={accountView} />
    </main>
  );
}

function OrganizationsView({ currentView }: { currentView: string }) {
  const {
    localization: contextLocalization,
    account: accountOptions,
    Link,
  } = useContext(AuthUIContext);

  const localization = useMemo(
    () => contextLocalization,
    [contextLocalization]
  );

  const labelMap: Record<string, string> = {
    ACCOUNT: localization.ACCOUNT,
    SECURITY: localization.SECURITY,
    ORGANIZATIONS: localization.ORGANIZATIONS,
  };

  return (
    <div className="flex w-full grow flex-col gap-4 md:flex-row md:gap-12">
      <div className="hidden md:block">
        <div className="flex w-48 flex-col gap-1 lg:w-60">
          {navItems.map((item) => (
            <Link
              href={`${accountOptions?.basePath}/${item.view}`}
              key={item.view}
            >
              <Button
                className={cn(
                  "w-full justify-start px-4 transition-none",
                  currentView === item.view
                    ? "font-semibold"
                    : "text-foreground/70"
                )}
                size="lg"
                variant="ghost"
              >
                {labelMap[item.label]}
              </Button>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid w-full gap-4 md:gap-6">
        <OrganizationsCard />
        <UserInvitationsCard />
      </div>
    </div>
  );
}
