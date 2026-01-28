import { db } from "@ticky-bot/db";
import * as schema from "@ticky-bot/db/schema/auth";
import { env } from "@ticky-bot/env/server";
import { betterAuth, type SocialProviders } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, openAPI, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";

const getSocialProviders = (): SocialProviders => {
  const providers: SocialProviders = {};

  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    providers.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      scope: env.GITHUB_OAUTH_SCOPES.split(" "),
      prompt: "consent",
    };
  }

  if (env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET) {
    providers.slack = {
      clientId: env.SLACK_CLIENT_ID,
      clientSecret: env.SLACK_CLIENT_SECRET,
      prompt: "consent",
    };
  }

  if (env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET) {
    providers.atlassian = {
      clientId: env.ATLASSIAN_CLIENT_ID,
      clientSecret: env.ATLASSIAN_CLIENT_SECRET,
      scope: env.ATLASSIAN_OAUTH_SCOPES.split(" "),
      prompt: "consent",
    };
  }

  return providers;
};

const socialProviders = getSocialProviders();
const trustedProviders = Object.keys(socialProviders);

export const auth = betterAuth({
  baseURL: env.APP_BASE_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  trustedOrigins: Array.from(
    new Set(
      [env.APP_BASE_URL]
        .flatMap((origin) => origin.split(","))
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
    )
  ),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    autoSignIn: true,
  },
  socialProviders,
  account: {
    accountLinking: {
      enabled: trustedProviders.length > 0,
      trustedProviders,
    },
    encryptOAuthTokens: true,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: true,
    },
  },
  plugins: [tanstackStartCookies(), openAPI(), admin(), organization()],
});
