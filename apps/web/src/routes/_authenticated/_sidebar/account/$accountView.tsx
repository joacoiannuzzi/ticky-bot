import {
  AccountSettingsCards,
  AccountView,
  SecuritySettingsCards,
} from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/_sidebar/account/$accountView"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { accountView } = Route.useParams();
  const { appConfig } = Route.useRouteContext();

  if (appConfig.appMode === "standalone") {
    return (
      <main className="container mx-auto h-full overflow-y-scroll pt-4">
        <AccountSettingsCards />
        <SecuritySettingsCards />
      </main>
    );
  }

  return (
    <main className="container mx-auto h-full overflow-y-scroll pt-4">
      <AccountView pathname={accountView} />
    </main>
  );
}
