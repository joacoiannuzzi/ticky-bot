import { AccountView } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/_sidebar/account/$accountView"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { accountView } = Route.useParams();
  return (
    <main className="container mx-auto h-full overflow-y-scroll pt-4">
      <AccountView pathname={accountView} />
    </main>
  );
}
