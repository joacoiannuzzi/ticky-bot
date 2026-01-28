import { createFileRoute, redirect } from "@tanstack/react-router";
import { getUserSession } from "@/functions/get-user-session";

export const Route = createFileRoute("/auth")({
  beforeLoad: async ({ location }) => {
    // if page is sign-out, continue to sign-out page
    if (location.pathname === "/auth/sign-out") {
      return;
    }

    const session = await getUserSession();
    if (session) {
      throw redirect({ to: "/" });
    }
  },
});
