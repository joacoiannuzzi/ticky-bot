import { createFileRoute } from "@tanstack/react-router";
import {
  findOrganizationBySlackTeamId,
  updateOrganizationSlackInstall,
  verifyOrganizationAdmin,
  verifySlackInstallState,
} from "@ticky-bot/api/slack-install";
import { auth } from "@ticky-bot/auth";
import { env } from "@ticky-bot/env/server";
import { z } from "zod";

const slackPayloadSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  access_token: z.string().optional(),
  bot_user_id: z.string().optional(),
  team: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
});

const handleCallback = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return new Response(`Slack installation failed: ${error}`, { status: 400 });
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!(code && state)) {
    return new Response("Missing Slack authorization response", {
      status: 400,
    });
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const payload = verifySlackInstallState(state);
  if (!payload) {
    return new Response("Invalid Slack state", { status: 400 });
  }

  if (payload.userId !== session.user.id) {
    return new Response("Slack install user mismatch", { status: 403 });
  }

  const isAdmin = await verifyOrganizationAdmin(
    session.user.id,
    payload.organizationId
  );
  if (!isAdmin) {
    return new Response("Forbidden", { status: 403 });
  }

  if (!(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET)) {
    return new Response("Slack client credentials not configured", {
      status: 500,
    });
  }

  const redirectUri = new URL(
    "/api/bot-installer/callback",
    env.APP_BASE_URL
  ).toString();
  const body = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    client_secret: env.SLACK_CLIENT_SECRET,
    code,
    redirect_uri: redirectUri,
  });

  const slackResponse = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const slackPayloadResult = slackPayloadSchema.safeParse(
    await slackResponse.json()
  );
  if (!slackPayloadResult.success) {
    return new Response("Slack installation failed", { status: 400 });
  }

  const slackPayload = slackPayloadResult.data;

  if (!slackPayload.ok) {
    return new Response(slackPayload.error ?? "Slack installation failed", {
      status: 400,
    });
  }

  const teamId = slackPayload.team?.id;
  const teamName = slackPayload.team?.name ?? null;
  const botToken = slackPayload.access_token;
  const botUserId = slackPayload.bot_user_id ?? null;

  if (!(teamId && botToken)) {
    return new Response("Slack installation missing team or token", {
      status: 400,
    });
  }

  const existingOrg = await findOrganizationBySlackTeamId(teamId);

  if (existingOrg && existingOrg.id !== payload.organizationId) {
    return new Response(
      "This Slack workspace is already linked to another organization",
      { status: 409 }
    );
  }

  await updateOrganizationSlackInstall({
    organizationId: payload.organizationId,
    slackTeamId: teamId,
    slackTeamName: teamName,
    slackBotToken: botToken,
    slackBotUserId: botUserId,
  });

  return Response.redirect(
    new URL("/app/organization/config", env.APP_BASE_URL).toString()
  );
};

export const Route = createFileRoute("/api/bot-installer/callback")({
  server: {
    handlers: {
      GET: handleCallback,
    },
  },
});
