import { createFileRoute } from "@tanstack/react-router";
import {
  clearOrganizationSlackInstall,
  verifyOrganizationAdmin,
} from "@ticky-bot/api/slack-install";
import { auth } from "@ticky-bot/auth";
import { env } from "@ticky-bot/env/server";

const handleDisconnect = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId");

  if (!organizationId) {
    return new Response("Missing organizationId", { status: 400 });
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const isAdmin = await verifyOrganizationAdmin(
    session.user.id,
    organizationId
  );
  if (!isAdmin) {
    return new Response("Forbidden", { status: 403 });
  }

  await clearOrganizationSlackInstall(organizationId);

  return Response.redirect(
    new URL("/organization/config", env.BETTER_AUTH_URL).toString()
  );
};

export const Route = createFileRoute("/api/bot-installer/disconnect")({
  server: {
    handlers: {
      GET: handleDisconnect,
    },
  },
});
