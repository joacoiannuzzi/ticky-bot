import {
  AccountSettingsCards,
  AccountView,
  SecuritySettingsCards,
} from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/app/_sidebar/account/$accountView")({
  component: RouteComponent,
});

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

  return (
    <main className="container mx-auto h-full overflow-y-scroll pt-4">
      <AccountView pathname={accountView} />
    </main>
  );
}
