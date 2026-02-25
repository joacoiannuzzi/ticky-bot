"use client";

import {
  AuthUIContext,
  OrganizationLogo,
  SettingsCard,
} from "@daveyplate/better-auth-ui";
import type { Organization } from "better-auth/plugins/organization";
import { EllipsisIcon, Loader2, LogOutIcon, SettingsIcon } from "lucide-react";
import { useCallback, useContext, useState } from "react";

import { CreateOrganizationDialog } from "@/components/create-organization-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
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

function LeaveOrganizationDialog({
  organization,
  open,
  onOpenChange,
}: {
  organization: Organization;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { authClient, localization, toast } = useContext(AuthUIContext);

  const [isLeaving, setIsLeaving] = useState(false);

  const handleLeaveOrganization = async () => {
    setIsLeaving(true);

    const result = await authClient.organization.leave({
      organizationId: organization.id,
    });

    if (result.error) {
      toast({
        variant: "error",
        message: result.error.message ?? "Failed to leave organization",
      });
      setIsLeaving(false);
      return;
    }

    toast({
      variant: "success",
      message: localization.LEAVE_ORGANIZATION_SUCCESS,
    });

    onOpenChange(false);
    setIsLeaving(false);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-lg md:text-xl">
            {localization.LEAVE_ORGANIZATION}
          </DialogTitle>
          <DialogDescription className="text-xs md:text-sm">
            {localization.LEAVE_ORGANIZATION_CONFIRM}
          </DialogDescription>
        </DialogHeader>

        <Card className="my-2 flex-row p-4">
          <OrganizationCellView organization={organization} />
        </Card>

        <DialogFooter>
          <Button
            disabled={isLeaving}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            {localization.CANCEL}
          </Button>

          <Button
            disabled={isLeaving}
            onClick={handleLeaveOrganization}
            type="button"
            variant="destructive"
          >
            {isLeaving && <Loader2 className="animate-spin" />}
            {localization.LEAVE_ORGANIZATION}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OrganizationCell({ organization }: { organization: Organization }) {
  const {
    authClient,
    localization,
    organization: organizationOptions,
    navigate,
    toast,
  } = useContext(AuthUIContext);

  const { pathMode } = organizationOptions || {};

  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false);
  const [isManagingOrganization, setIsManagingOrganization] = useState(false);

  const handleManageOrganization = useCallback(async () => {
    setIsManagingOrganization(true);

    if (pathMode === "slug") {
      navigate(
        `${organizationOptions?.basePath}/${organization.slug}/${organizationOptions?.viewPaths.SETTINGS}`
      );
      return;
    }

    const result = await authClient.organization.setActive({
      organizationId: organization.id,
    });

    if (result.error) {
      toast({
        variant: "error",
        message: result.error.message ?? "Failed to set organization active",
      });
      setIsManagingOrganization(false);
      return;
    }

    navigate(
      `${organizationOptions?.basePath}/${organizationOptions?.viewPaths?.SETTINGS}`
    );
  }, [
    authClient,
    organization.id,
    organization.slug,
    organizationOptions?.basePath,
    organizationOptions?.viewPaths?.SETTINGS,
    pathMode,
    navigate,
    toast,
  ]);

  return (
    <>
      <Card className="flex-row p-4">
        <OrganizationCellView organization={organization} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              className="relative ms-auto"
              disabled={isManagingOrganization}
              size="icon"
              type="button"
              variant="outline"
            >
              {isManagingOrganization ? (
                <Loader2 className="animate-spin" />
              ) : (
                <EllipsisIcon />
              )}
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent>
            <DropdownMenuItem
              disabled={isManagingOrganization}
              onClick={handleManageOrganization}
            >
              <SettingsIcon />
              {localization.MANAGE_ORGANIZATION}
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => setIsLeaveDialogOpen(true)}
              variant="destructive"
            >
              <LogOutIcon />
              {localization.LEAVE_ORGANIZATION}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Card>

      <LeaveOrganizationDialog
        onOpenChange={setIsLeaveDialogOpen}
        open={isLeaveDialogOpen}
        organization={organization}
      />
    </>
  );
}

export function OrganizationsCard() {
  const {
    hooks: { useListOrganizations },
    localization,
  } = useContext(AuthUIContext);

  const { data: organizations, isPending: organizationsPending } =
    useListOrganizations();

  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  return (
    <>
      <SettingsCard
        action={() => setCreateDialogOpen(true)}
        actionLabel={localization.CREATE_ORGANIZATION}
        description={localization.ORGANIZATIONS_DESCRIPTION}
        instructions={localization.ORGANIZATIONS_INSTRUCTIONS}
        isPending={organizationsPending ?? false}
        title={localization.ORGANIZATIONS}
      >
        <CardContent className="grid gap-4">
          {organizationsPending && (
            <Card className="flex-row items-center p-4">
              <OrganizationCellView isPending />
            </Card>
          )}
          {organizations?.map((organization) => (
            <OrganizationCell
              key={organization.id}
              organization={organization}
            />
          ))}
        </CardContent>
      </SettingsCard>

      <CreateOrganizationDialog
        onOpenChange={setCreateDialogOpen}
        open={createDialogOpen}
      />
    </>
  );
}
