import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/app/_sidebar/")({
  beforeLoad: () => {
    throw redirect({ to: "/app/organization/usage", search: { days: 30 } });
  },
});
