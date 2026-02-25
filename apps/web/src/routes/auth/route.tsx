import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/auth")({
  beforeLoad: ({ location, context }) => {
    // if page is sign-out, continue to sign-out page
    if (location.pathname === "/auth/sign-out") {
      return;
    }

    const session = context.session;
    if (session) {
      const searchParams = new URLSearchParams(location.search);
      const redirectTo = searchParams.get("redirectTo");

      throw redirect({ to: redirectTo ?? "/app" });
    }
  },
});
