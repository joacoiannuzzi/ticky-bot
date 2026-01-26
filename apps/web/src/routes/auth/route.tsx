import { createFileRoute, redirect } from "@tanstack/react-router";
import { getUserSession } from "@/functions/get-user-session";

export const Route = createFileRoute("/auth")({
  beforeLoad: async () => {
    const session = await getUserSession();
    if (session) {
      throw redirect({ to: "/" });
    }
  },
});
