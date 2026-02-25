import {
  AuthUIContext,
  DeleteOrganizationCard,
  OrganizationLogoCard,
  OrganizationNameCard,
} from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useContext } from "react";
import { OrganizationNav } from "@/components/organization-nav";
import { getActiveMember } from "@/functions/get-active-member";

export const Route = createFileRoute("/app/_sidebar/organization/settings")({
  loader: () => getActiveMember(),
  component: OrganizationSettingsPage,
});

function OrganizationSettingsPage() {
  const { organization: organizationOptions } = useContext(AuthUIContext);
  const activeMember = Route.useLoaderData();
  const isOwner = activeMember?.role === "owner";

  return (
    <main className="container mx-auto h-full overflow-y-scroll p-4 md:p-6">
      <div className="flex w-full grow flex-col gap-4 md:flex-row md:gap-12">
        <OrganizationNav />
        <div className="flex w-full flex-1 flex-col gap-4 md:gap-6">
          {organizationOptions?.logo && <OrganizationLogoCard />}
          <OrganizationNameCard />
          {isOwner && <DeleteOrganizationCard />}
        </div>
      </div>
    </main>
  );
}
