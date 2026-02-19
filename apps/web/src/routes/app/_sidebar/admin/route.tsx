import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/app/_sidebar/admin")({
  beforeLoad: ({ context }) => {
    const session = context.session;
    if (session?.user?.role !== "admin") {
      throw redirect({ to: "/app" });
    }
  },
  component: () => <Outlet />,
});
