import { db } from "@ticky-bot/db";
import * as schema from "@ticky-bot/db/schema/auth";
import { env } from "@ticky-bot/env/server";
import { encrypt } from "@ticky-bot/shared/crypto";
import { betterAuth, type SocialProviders } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, openAPI, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { desc, eq } from "drizzle-orm";

const getSocialProviders = (): SocialProviders => ({
  ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? {
        github: {
          clientId: env.GITHUB_CLIENT_ID,
          clientSecret: env.GITHUB_CLIENT_SECRET,
          scope: env.GITHUB_OAUTH_SCOPES.split(" "),
          prompt: "consent",
        },
      }
    : {}),
  ...(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET
    ? {
        slack: {
          clientId: env.SLACK_CLIENT_ID,
          clientSecret: env.SLACK_CLIENT_SECRET,
          prompt: "consent",
        },
      }
    : {}),
  ...(env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET
    ? {
        atlassian: {
          clientId: env.ATLASSIAN_CLIENT_ID,
          clientSecret: env.ATLASSIAN_CLIENT_SECRET,
          scope: env.ATLASSIAN_OAUTH_SCOPES.split(" "),
          prompt: "consent",
        },
      }
    : {}),
});

const socialProviders = getSocialProviders();
const trustedProviders = Object.keys(socialProviders);

interface AccountTokenFields {
  accessToken?: string | null | undefined;
  refreshToken?: string | null | undefined;
  idToken?: string | null | undefined;
}

function encryptAccountTokens<T extends AccountTokenFields>(account: T): T {
  return {
    ...account,
    ...(typeof account.accessToken === "string"
      ? { accessToken: encrypt(account.accessToken) }
      : {}),
    ...(typeof account.refreshToken === "string"
      ? { refreshToken: encrypt(account.refreshToken) }
      : {}),
    ...(typeof account.idToken === "string"
      ? { idToken: encrypt(account.idToken) }
      : {}),
  };
}

const trustedOrigins = Array.from(
  new Set(
    [
      env.APP_BASE_URL,
      env.NODE_ENV === "development" ? "http://localhost:3001" : null,
    ]
      .filter((origin) => origin !== null)
      .flatMap((origin) => origin.split(","))
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  )
);
export const auth = betterAuth({
  baseURL: env.APP_BASE_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  databaseHooks: {
    user: {
      create: {
        async before(user, _context) {
          // First user ever gets admin role
          const existingUser = await db.query.user.findFirst();
          if (!existingUser) {
            return { data: { ...user, role: "admin" } };
          }
          return { data: user };
        },
        async after(user, _context) {
          // Create a default organization for every new user
          const emailPrefix = user.email.split("@")[0] ?? user.email;
          const slug = emailPrefix.toLowerCase().replace(/[^a-z0-9-]/g, "-");
          const orgId = crypto.randomUUID();
          const now = new Date();

          await db.insert(schema.organization).values({
            id: orgId,
            name: emailPrefix,
            slug: `${slug}-${orgId.slice(0, 8)}`,
            createdAt: now,
          });

          await db.insert(schema.member).values({
            id: crypto.randomUUID(),
            organizationId: orgId,
            userId: user.id,
            role: "owner",
            createdAt: now,
          });
        },
      },
    },
    session: {
      create: {
        async before(session, _context) {
          // Set activeOrganizationId to the user's most recent org
          const membership = await db.query.member.findFirst({
            where: eq(schema.member.userId, session.userId),
            orderBy: [desc(schema.member.createdAt)],
          });
          if (membership) {
            return {
              data: {
                ...session,
                activeOrganizationId: membership.organizationId,
              },
            };
          }
          return { data: session };
        },
      },
    },
    account: {
      create: {
        before(account, _context) {
          return Promise.resolve({
            data: encryptAccountTokens(account),
          });
        },
      },
      update: {
        before(account, _context) {
          return Promise.resolve({
            data: encryptAccountTokens(account),
          });
        },
      },
    },
  },
  trustedOrigins,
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
