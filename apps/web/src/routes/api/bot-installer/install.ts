import { createFileRoute } from "@tanstack/react-router";
import {
  createSlackInstallState,
  verifyOrganizationAdmin,
} from "@ticky-bot/api/slack-install";
import { auth } from "@ticky-bot/auth";
import { env } from "@ticky-bot/env/server";

// const slackBotScopes = [
//   "app_mentions:read",
//   "channels:history",
//   "channels:read",
//   "chat:write",
//   "commands",
//   "groups:history",
//   "groups:read",
//   "im:history",
//   "im:read",
//   "mpim:history",
//   "mpim:read",
//   "reactions:read",
//   "reactions:write",
//   "users:read",
// ];

const handleInstall = async ({ request }: { request: Request }) => {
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

  if (!(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET)) {
    return new Response("Slack client credentials not configured", {
      status: 500,
    });
  }

  const state = createSlackInstallState({
    organizationId,
    userId: session.user.id,
    issuedAt: Date.now(),
  });

  const redirectUri = new URL(
    "/api/bot-installer/callback",
    env.BETTER_AUTH_URL
  ).toString();
  const authorizeUrl = new URL("https://slack.com/oauth/v2/authorize");
  authorizeUrl.searchParams.set("client_id", env.SLACK_CLIENT_ID);
  // authorizeUrl.searchParams.set("scope", slackBotScopes.join(","));
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("state", state);

  return Response.redirect(authorizeUrl.toString());
};

export const Route = createFileRoute("/api/bot-installer/install")({
  server: {
    handlers: {
      GET: handleInstall,
    },
  },
});
