import { db, STANDALONE_ORG_ID } from "@ticky-bot/db";
import * as schema from "@ticky-bot/db/schema/auth";
import { orgSetting } from "@ticky-bot/db/schema/bot";
import {
  EmailVerification,
  isEmailEnabled,
  OrganizationInvitation,
  PasswordReset,
  sendEmail,
  Welcome,
} from "@ticky-bot/email";
import { env } from "@ticky-bot/env/server";
import { encrypt } from "@ticky-bot/shared/crypto";
import { betterAuth, type SocialProviders } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, openAPI, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { and, desc, eq } from "drizzle-orm";

const isStandaloneMode = env.APP_MODE === "standalone";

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
      env.NODE_ENV === "development" ? "http://ticky.localhost:1355" : null,
      env.NODE_ENV === "development" ? "http://*.ticky.localhost:1355" : null,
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
  advanced: {
    crossSubDomainCookies: {
      enabled: env.NODE_ENV === "development",
      domain: "ticky.localhost",
    },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  databaseHooks: {
    user: {
      create: {
        async before(user, _context) {
          // In standalone mode, all users are admins
          if (isStandaloneMode) {
            return { data: { ...user, role: "admin" } };
          }
          // In multiple mode, only the first user gets admin role
          const existingUser = await db.query.user.findFirst();
          if (!existingUser) {
            return { data: { ...user, role: "admin" } };
          }
          return { data: user };
        },
        async after(user, _context) {
          // Send welcome email (fire-and-forget, intentionally not awaited)
          sendEmail({
            to: user.email,
            subject: "Welcome to Ticky Bot",
            react: Welcome({ name: user.name }),
          });

          if (isStandaloneMode) {
            // In standalone mode, add every new user to the default organization
            const existingMember = await db.query.member.findFirst({
              where: and(
                eq(schema.member.organizationId, STANDALONE_ORG_ID),
                eq(schema.member.userId, user.id)
              ),
            });

            if (!existingMember) {
              // First user becomes owner, subsequent users become members
              const existingMembers = await db.query.member.findFirst({
                where: eq(schema.member.organizationId, STANDALONE_ORG_ID),
              });
              const role = existingMembers ? "member" : "owner";

              await db.insert(schema.member).values({
                id: crypto.randomUUID(),
                organizationId: STANDALONE_ORG_ID,
                userId: user.id,
                role,
                createdAt: new Date(),
              });
            }
            return;
          }

          // If this user has a pending invitation, skip creating a personal org —
          // they'll join an existing org when they accept the invitation.
          const pendingInvitation = await db.query.invitation.findFirst({
            where: and(
              eq(schema.invitation.email, user.email),
              eq(schema.invitation.status, "pending")
            ),
          });
          if (pendingInvitation) {
            return;
          }

          // In multiple mode, create a default organization for every new user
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
          // Prefer the user's last actively used organization
          const userData = await db.query.user.findFirst({
            where: eq(schema.user.id, session.userId),
            columns: { lastActiveOrganizationId: true },
          });

          if (userData?.lastActiveOrganizationId) {
            // Verify the user is still a member of that org
            const stillMember = await db.query.member.findFirst({
              where: and(
                eq(schema.member.userId, session.userId),
                eq(
                  schema.member.organizationId,
                  userData.lastActiveOrganizationId
                )
              ),
            });
            if (stillMember) {
              return {
                data: {
                  ...session,
                  activeOrganizationId: userData.lastActiveOrganizationId,
                },
              };
            }
          }

          // Fall back to the most recently joined org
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
      update: {
        async after(session) {
          // Persist the active organization so it's restored on next login
          const orgId = session.activeOrganizationId;
          if (typeof orgId === "string") {
            await db
              .update(schema.user)
              .set({ lastActiveOrganizationId: orgId })
              .where(eq(schema.user.id, session.userId));
          }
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
      delete: {
        async after(account, _context) {
          if (account.providerId !== "github") {
            return;
          }
          // Clear GitHub org/repo access settings for all orgs the user belongs to
          const memberships = await db.query.member.findMany({
            where: eq(schema.member.userId, account.userId),
          });

          for (const membership of memberships) {
            await db
              .update(orgSetting)
              .set({ allowedOrgs: null, allowedRepos: null })
              .where(eq(orgSetting.organizationId, membership.organizationId));
          }
        },
      },
    },
  },
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    autoSignIn: true,
    sendResetPassword: ({ user, url }) =>
      sendEmail({
        to: user.email,
        subject: "Reset your password",
        react: PasswordReset({ name: user.name, url }),
      }),
  },
  emailVerification: {
    sendVerificationEmail: ({ user, url }) =>
      sendEmail({
        to: user.email,
        subject: "Verify your email address",
        react: EmailVerification({ name: user.name, url }),
      }),
    sendOnSignUp: isEmailEnabled,
    autoSignInAfterVerification: true,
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
  plugins: [
    tanstackStartCookies(),
    openAPI(),
    admin({}),
    organization({
      ...(isStandaloneMode
        ? {
            allowUserToCreateOrganization: false,
          }
        : {}),
      sendInvitationEmail(data) {
        const inviteLink = `${env.APP_BASE_URL}/accept-invitation?invitationId=${data.id}`;
        return sendEmail({
          to: data.email,
          subject: `You've been invited to join ${data.organization.name}`,
          react: OrganizationInvitation({
            inviterName: data.inviter.user.name,
            inviterEmail: data.inviter.user.email,
            organizationName: data.organization.name,
            inviteLink,
            role: data.role,
          }),
        });
      },
    }),
  ],
});
