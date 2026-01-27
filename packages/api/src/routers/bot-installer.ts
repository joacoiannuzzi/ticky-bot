import { ORPCError } from "@orpc/server";
import { env } from "@ticky-bot/env/server";
import z from "zod";
import { protectedProcedure } from "../index";
import {
  clearOrganizationSlackInstall,
  createSlackInstallState,
  verifyOrganizationAdmin,
} from "../slack-install";

const slackBotScopes = [
  "app_mentions:read",
  "channels:history",
  "channels:read",
  "chat:write",
  "commands",
  "groups:history",
  "groups:read",
  "im:history",
  "im:read",
  "mpim:history",
  "mpim:read",
  "reactions:read",
  "reactions:write",
  "users:read",
];

const getSlackCredentials = () => {
  const { SLACK_CLIENT_ID, SLACK_CLIENT_SECRET } = env;
  if (!(SLACK_CLIENT_ID && SLACK_CLIENT_SECRET)) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Slack client credentials not configured",
    });
  }
  return {
    clientId: SLACK_CLIENT_ID,
    clientSecret: SLACK_CLIENT_SECRET,
  };
};

const ensureOrganizationAdmin = async (
  userId: string,
  organizationId: string
) => {
  const isAdmin = await verifyOrganizationAdmin(userId, organizationId);
  if (!isAdmin) {
    throw new ORPCError("FORBIDDEN", {
      message: "You must be an admin to perform this action",
    });
  }
};

export const botInstallerRouter = {
  install: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await ensureOrganizationAdmin(
        context.session.user.id,
        input.organizationId
      );
      const { clientId } = getSlackCredentials();

      const state = createSlackInstallState({
        organizationId: input.organizationId,
        userId: context.session.user.id,
        issuedAt: Date.now(),
      });

      const redirectUri = new URL(
        "/api/bot-installer/callback",
        env.BETTER_AUTH_URL
      ).toString();
      const authorizeUrl = new URL("https://slack.com/oauth/v2/authorize");
      authorizeUrl.searchParams.set("client_id", clientId);
      authorizeUrl.searchParams.set("scope", slackBotScopes.join(","));
      authorizeUrl.searchParams.set("redirect_uri", redirectUri);
      authorizeUrl.searchParams.set("state", state);

      return { redirectUrl: authorizeUrl.toString() };
    }),

  disconnect: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await ensureOrganizationAdmin(
        context.session.user.id,
        input.organizationId
      );
      await clearOrganizationSlackInstall(input.organizationId);

      return {
        redirectUrl: new URL(
          "/organization/config",
          env.BETTER_AUTH_URL
        ).toString(),
      };
    }),
};
