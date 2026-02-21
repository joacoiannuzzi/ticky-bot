import { OrganizationView } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { getActiveMember } from "@/functions/get-active-member";

export const Route = createFileRoute("/app/_sidebar/organization/members")({
  loader: () => getActiveMember(),
  component: OrganizationMembersPage,
});

function OrganizationMembersPage() {
  const activeMember = Route.useLoaderData();
  const memberRole = activeMember?.role;
  const isOrgAdmin = memberRole === "owner" || memberRole === "admin";

  if (!isOrgAdmin) {
    return (
      <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
        <div className="flex flex-col items-center justify-center py-12">
          <Users className="mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="mb-2 font-semibold text-lg">Access Denied</h2>
          <p className="text-center text-muted-foreground">
            Only organization owners and admins can manage members.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Members</h1>
        <p className="text-muted-foreground">
          Manage your organization's members, invite new users, and assign
          roles.
        </p>
      </div>
      <OrganizationView pathname="members" />
    </main>
  );
}
