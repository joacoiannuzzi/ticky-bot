import { Octokit } from "@octokit/rest";
import { ORPCError } from "@orpc/server";
import { db, schema } from "@ticky-bot/db";
import { decrypt } from "@ticky-bot/shared/crypto";
import { and, eq } from "drizzle-orm";
import z from "zod";

import { protectedProcedure } from "../index";

const verifyOrgAdmin = async (userId: string, organizationId: string) => {
  const memberRecord = await db.query.member.findFirst({
    where: and(
      eq(schema.member.userId, userId),
      eq(schema.member.organizationId, organizationId)
    ),
  });

  if (!(memberRecord && ["admin", "owner"].includes(memberRecord.role))) {
    throw new ORPCError("FORBIDDEN", {
      message: "You must be an admin to perform this action",
    });
  }

  return memberRecord;
};

const getGitHubAccessToken = async (userId: string) => {
  const [githubAccount] = await db
    .select({ accessToken: schema.account.accessToken })
    .from(schema.account)
    .where(
      and(
        eq(schema.account.userId, userId),
        eq(schema.account.providerId, "github")
      )
    );

  if (!githubAccount?.accessToken) {
    throw new ORPCError("BAD_REQUEST", {
      message: "GitHub account is not connected",
    });
  }

  return safeDecryptToken(githubAccount.accessToken);
};

const createGitHubClient = (token: string) =>
  new Octokit({
    auth: token,
  });

const withGitHubErrorHandling = async <T>(
  action: () => Promise<T>
): Promise<T> => {
  try {
    return await action();
  } catch (error: unknown) {
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? (error as { status?: number }).status
        : undefined;
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? (error as { message?: string }).message
        : "GitHub request failed";

    throw new ORPCError(
      status === 401 || status === 403 ? "UNAUTHORIZED" : "BAD_REQUEST",
      {
        message: message ?? "GitHub request failed",
      }
    );
  }
};

const normalizeGitHubList = (entries: string[]) =>
  Array.from(new Set(entries)).sort((a, b) => a.localeCompare(b));

const safeDecryptToken = (token: string): string => {
  try {
    return decrypt(token);
  } catch {
    return token;
  }
};

export const organizationRouter = {
  linkSlack: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        slackTeamId: z.string(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const existingOrg = await db.query.organization.findFirst({
        where: eq(schema.organization.slackTeamId, input.slackTeamId),
      });

      if (existingOrg && existingOrg.id !== input.organizationId) {
        throw new ORPCError("CONFLICT", {
          message:
            "This Slack workspace is already linked to another organization",
        });
      }

      const [updated] = await db
        .update(schema.organization)
        .set({ slackTeamId: input.slackTeamId })
        .where(eq(schema.organization.id, input.organizationId))
        .returning();

      return updated;
    }),

  unlinkSlack: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const [updated] = await db
        .update(schema.organization)
        .set({ slackTeamId: null })
        .where(eq(schema.organization.id, input.organizationId))
        .returning();

      return updated;
    }),

  getSettings: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      const memberRecord = await db.query.member.findFirst({
        where: and(
          eq(schema.member.userId, context.session.user.id),
          eq(schema.member.organizationId, input.organizationId)
        ),
      });

      if (!memberRecord) {
        throw new ORPCError("FORBIDDEN", {
          message: "You are not a member of this organization",
        });
      }

      const org = await db.query.organization.findFirst({
        where: eq(schema.organization.id, input.organizationId),
      });

      if (!org) {
        throw new ORPCError("NOT_FOUND", {
          message: "Organization not found",
        });
      }

      const settings = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, input.organizationId),
      });

      return {
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          slackTeamId: org.slackTeamId,
          slackTeamName: org.slackTeamName,
          slackBotUserId: org.slackBotUserId,
        },
        settings: settings
          ? {
              allowedOrgs: settings.allowedOrgs
                ? (JSON.parse(settings.allowedOrgs) as string[])
                : [],
              allowedRepos: settings.allowedRepos
                ? (JSON.parse(settings.allowedRepos) as string[])
                : [],
              updatedAt: settings.updatedAt,
            }
          : null,
      };
    }),

  updateSettings: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        allowedOrgs: z.array(z.string()).optional(),
        allowedRepos: z.array(z.string()).optional(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const existing = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, input.organizationId),
      });

      const updateData = {
        ...(input.allowedOrgs !== undefined && {
          allowedOrgs: JSON.stringify(input.allowedOrgs),
        }),
        ...(input.allowedRepos !== undefined && {
          allowedRepos: JSON.stringify(input.allowedRepos),
        }),
      };

      if (existing) {
        const [updated] = await db
          .update(schema.orgSetting)
          .set(updateData)
          .where(eq(schema.orgSetting.organizationId, input.organizationId))
          .returning();
        return updated;
      }

      const [created] = await db
        .insert(schema.orgSetting)
        .values({
          organizationId: input.organizationId,
          allowedOrgs: input.allowedOrgs
            ? JSON.stringify(input.allowedOrgs)
            : null,
          allowedRepos: input.allowedRepos
            ? JSON.stringify(input.allowedRepos)
            : null,
        })
        .returning();

      return created;
    }),

  getGithubOrganizations: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);
      const token = await getGitHubAccessToken(context.session.user.id);
      const octokit = createGitHubClient(token);
      const orgs = await withGitHubErrorHandling<Array<{ login?: string }>>(
        () =>
          octokit.paginate(octokit.rest.orgs.listForAuthenticatedUser, {
            per_page: 100,
          })
      );

      return normalizeGitHubList(
        orgs
          .map((org) => org.login)
          .filter((org): org is string => typeof org === "string")
      );
    }),

  getGithubRepositories: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);
      const token = await getGitHubAccessToken(context.session.user.id);
      const octokit = createGitHubClient(token);
      const repos = await withGitHubErrorHandling<
        Array<{ full_name?: string }>
      >(() =>
        octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
          per_page: 100,
          sort: "updated",
          affiliation: "owner,collaborator,organization_member",
        })
      );

      return normalizeGitHubList(
        repos
          .map((repo) => repo.full_name)
          .filter((repo): repo is string => typeof repo === "string")
      );
    }),
};
