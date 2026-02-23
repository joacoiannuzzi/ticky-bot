import {
  AuthUIContext,
  DeleteOrganizationCard,
  OrganizationInvitationsCard,
  OrganizationLogoCard,
  OrganizationMembersCard,
  OrganizationNameCard,
  OrganizationView,
} from "@daveyplate/better-auth-ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useContext } from "react";
import { match } from "ts-pattern";

export const Route = createFileRoute(
  "/app/_sidebar/organization/$organizationView"
)({
  component: RouteComponent,
});

const navItems = [
  { path: "settings", label: "Settings" },
  { path: "members", label: "Members" },
  { path: "invitations", label: "Invitations" },
] as const;

function OrganizationNav({ active }: { active: string }) {
  return (
    <div className="hidden md:block">
      <div className="flex w-48 flex-col gap-1 lg:w-60">
        {navItems.map((item) => (
          <Link
            className={`rounded-md px-3 py-2 text-sm ${
              active === item.path ? "font-semibold" : "text-foreground/70"
            }`}
            key={item.path}
            params={{ organizationView: item.path }}
            to="/app/organization/$organizationView"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function RouteComponent() {
  const { organizationView } = Route.useParams();
  const { organization: organizationOptions } = useContext(AuthUIContext);

  const content = match(organizationView)
    .with("settings", () => (
      <div className="flex w-full flex-col gap-4 md:gap-6">
        {organizationOptions?.logo && <OrganizationLogoCard />}
        <OrganizationNameCard />
        <DeleteOrganizationCard />
      </div>
    ))
    .with("members", () => <OrganizationMembersCard />)
    .with("invitations", () => <OrganizationInvitationsCard />)
    .otherwise(() => <OrganizationView hideNav pathname={organizationView} />);

  return (
    <main className="container mx-auto h-full overflow-y-scroll p-4 md:p-6">
      <div className="flex w-full grow flex-col gap-4 md:flex-row md:gap-12">
        <OrganizationNav active={organizationView} />
        <div className="flex-1">{content}</div>
      </div>
    </main>
  );
}
