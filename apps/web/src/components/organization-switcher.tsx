"use client";

import {
  AuthUIContext,
  OrganizationLogo,
  useCurrentOrganization,
} from "@daveyplate/better-auth-ui";
import type { Organization } from "better-auth/plugins/organization";
import {
  ChevronsUpDown,
  LogInIcon,
  PlusCircleIcon,
  SettingsIcon,
} from "lucide-react";
import { useCallback, useContext, useEffect, useState } from "react";

import { CreateOrganizationDialog } from "@/components/create-organization-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppMode } from "@/functions/get-app-config";
import { cn } from "@/lib/utils";

function OrganizationCellView({
  className,
  isPending = false,
  size,
  organization = null,
}: {
  className?: string;
  isPending?: boolean;
  size?: "sm" | "default" | "lg" | null;
  organization?: Organization | null;
}) {
  const { localization } = useContext(AuthUIContext);

  return (
    <div className={cn("flex items-center gap-2 truncate", className)}>
      <OrganizationLogo
        className={cn(size !== "sm" && "my-0.5")}
        isPending={isPending}
        localization={localization}
        organization={organization}
        size={size ?? null}
      />

      <div className="flex flex-col truncate text-left leading-tight">
        {isPending ? (
          <>
            <Skeleton
              className={cn(
                "max-w-full",
                size === "lg" ? "h-4.5 w-32" : "h-3.5 w-24"
              )}
            />
            {size !== "sm" && (
              <Skeleton
                className={cn(
                  "mt-1.5 max-w-full",
                  size === "lg" ? "h-3.5 w-24" : "h-3 w-16"
                )}
              />
            )}
          </>
        ) : (
          <span
            className={cn(
              "truncate font-semibold",
              size === "lg" ? "text-base" : "text-sm"
            )}
          >
            {organization?.name || localization?.ORGANIZATION}
          </span>
        )}
      </div>
    </div>
  );
}

function getSettingsHref(
  activeOrganization: Organization | null | undefined,
  pathMode: string | undefined,
  organizationOptions:
    | { basePath?: string; viewPaths: { SETTINGS: string } }
    | undefined,
  accountOptions:
    | { basePath?: string; viewPaths: { SETTINGS: string } }
    | undefined
): string {
  if (activeOrganization) {
    if (pathMode === "slug") {
      return `${organizationOptions?.basePath}/${activeOrganization.slug}/${organizationOptions?.viewPaths.SETTINGS}`;
    }
    return `${organizationOptions?.basePath}/${organizationOptions?.viewPaths.SETTINGS}`;
  }
  return `${accountOptions?.basePath}/${accountOptions?.viewPaths.SETTINGS}`;
}

function DropdownFooter({
  appMode,
  isPending,
  sessionData,
  localization,
  basePath,
  viewPaths,
  Link,
  onCreateOrg,
}: {
  appMode: AppMode;
  isPending: boolean | undefined;
  sessionData: unknown;
  localization: { CREATE_ORGANIZATION: string; SIGN_IN: string };
  basePath: string;
  viewPaths: { SIGN_IN: string };
  Link: React.ElementType;
  onCreateOrg: () => void;
}) {
  if (isPending || !sessionData) {
    return (
      <Link href={`${basePath}/${viewPaths.SIGN_IN}`}>
        <DropdownMenuItem>
          <LogInIcon />
          {localization.SIGN_IN}
        </DropdownMenuItem>
      </Link>
    );
  }

  if (appMode === "standalone") {
    return null;
  }

  return (
    <DropdownMenuItem onClick={onCreateOrg}>
      <PlusCircleIcon />
      {localization.CREATE_ORGANIZATION}
    </DropdownMenuItem>
  );
}

export function OrganizationSwitcher({ appMode }: { appMode: AppMode }) {
  const { open } = useSidebar();
  const size = open ? "default" : "icon";

  const {
    authClient,
    basePath,
    hooks: { useSession, useListOrganizations },
    localization,
    account: accountOptions,
    organization: organizationOptions,
    navigate,
    onSessionChange,
    toast,
    viewPaths,
    Link,
  } = useContext(AuthUIContext);

  const { pathMode, slug: contextSlug } = organizationOptions || {};

  const [activeOrganizationPending, setActiveOrganizationPending] =
    useState(false);
  const [isCreateOrgDialogOpen, setIsCreateOrgDialogOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const { data: sessionData, isPending: sessionPending } = useSession();
  const user = sessionData?.user;

  const { data: organizations, isPending: organizationsPending } =
    useListOrganizations();

  const {
    data: activeOrganization,
    isPending: organizationPending,
    isRefetching: organizationRefetching,
    refetch: organizationRefetch,
  } = useCurrentOrganization(contextSlug ? { slug: contextSlug } : {});

  const isPending =
    organizationsPending ||
    sessionPending ||
    activeOrganizationPending ||
    organizationPending;

  useEffect(() => {
    if (organizationRefetching) {
      return;
    }
    setActiveOrganizationPending(false);
  }, [organizationRefetching]);

  const switchOrganization = useCallback(
    async (organization: Organization | null) => {
      if (organization === null) {
        return;
      }

      if (pathMode === "slug") {
        navigate(`${organizationOptions?.basePath}/${organization.slug}`);
        return;
      }

      setActiveOrganizationPending(true);

      const result = await authClient.organization.setActive({
        organizationId: organization.id || null,
      });

      if (result.error) {
        toast({
          variant: "error",
          message: result.error.message ?? "Failed to switch organization",
        });
        setActiveOrganizationPending(false);
        return;
      }

      organizationRefetch?.();
      onSessionChange?.();
    },
    [
      authClient,
      toast,
      pathMode,
      organizationOptions?.basePath,
      navigate,
      organizationRefetch,
      onSessionChange,
    ]
  );

  useEffect(() => {
    if (
      !(activeOrganization || activeOrganizationPending) &&
      organizations &&
      organizations.length > 0 &&
      !sessionPending &&
      !organizationPending &&
      !contextSlug
    ) {
      switchOrganization(organizations[0] ?? null);
    }
  }, [
    activeOrganization,
    activeOrganizationPending,
    organizations,
    sessionPending,
    organizationPending,
    switchOrganization,
    contextSlug,
  ]);

  const settingsHref = getSettingsHref(
    activeOrganization,
    pathMode,
    organizationOptions,
    accountOptions
  );

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu onOpenChange={setDropdownOpen} open={dropdownOpen}>
          <DropdownMenuTrigger asChild>
            {size === "icon" ? (
              <Button
                className="size-fit rounded-full"
                size="icon"
                type="button"
                variant="ghost"
              >
                <OrganizationLogo
                  aria-label={localization.ORGANIZATION}
                  isPending={isPending ?? false}
                  localization={localization}
                  organization={activeOrganization ?? null}
                />
              </Button>
            ) : (
              <Button className="!p-2 h-fit w-full" size={size} variant="ghost">
                <OrganizationCellView
                  isPending={isPending ?? false}
                  organization={activeOrganization ?? null}
                  size={size}
                />
                <ChevronsUpDown className="ml-auto" />
              </Button>
            )}
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="start"
            className="w-[--radix-dropdown-menu-trigger-width] min-w-56 max-w-64"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <div className="flex items-center justify-between gap-2 p-2">
              {user || isPending ? (
                <>
                  <OrganizationCellView
                    isPending={
                      (isPending || activeOrganizationPending) ?? false
                    }
                    organization={activeOrganization ?? null}
                  />

                  {!isPending && (
                    <Link href={settingsHref}>
                      <Button
                        className="!size-8 ml-auto"
                        onClick={() => setDropdownOpen(false)}
                        size="icon"
                        variant="outline"
                      >
                        <SettingsIcon className="size-4" />
                      </Button>
                    </Link>
                  )}
                </>
              ) : (
                <div className="-my-1 text-muted-foreground text-xs">
                  {localization.ORGANIZATION}
                </div>
              )}
            </div>

            <DropdownMenuSeparator />

            {organizations?.map(
              (organization) =>
                organization.id !== activeOrganization?.id &&
                (pathMode === "slug" ? (
                  <Link
                    href={`${organizationOptions?.basePath}/${organization.slug}`}
                    key={organization.id}
                  >
                    <DropdownMenuItem>
                      <OrganizationCellView
                        isPending={isPending ?? false}
                        organization={organization}
                      />
                    </DropdownMenuItem>
                  </Link>
                ) : (
                  <DropdownMenuItem
                    key={organization.id}
                    onClick={() => switchOrganization(organization)}
                  >
                    <OrganizationCellView
                      isPending={isPending ?? false}
                      organization={organization}
                    />
                  </DropdownMenuItem>
                ))
            )}

            {organizations &&
              organizations.length > 0 &&
              organizations.length > 1 && <DropdownMenuSeparator />}

            <DropdownFooter
              appMode={appMode}
              basePath={basePath}
              isPending={isPending}
              Link={Link}
              localization={localization}
              onCreateOrg={() => setIsCreateOrgDialogOpen(true)}
              sessionData={sessionData}
              viewPaths={viewPaths}
            />
          </DropdownMenuContent>
        </DropdownMenu>

        <CreateOrganizationDialog
          onOpenChange={setIsCreateOrgDialogOpen}
          open={isCreateOrgDialogOpen}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
