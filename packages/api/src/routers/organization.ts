import { Octokit } from "@octokit/rest";
import { ORPCError } from "@orpc/server";
import { WebClient } from "@slack/web-api";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { and, eq } from "drizzle-orm";
import { Version3Client } from "jira.js";
import { Result, ResultAsync } from "neverthrow";
import { match } from "ts-pattern";
import z from "zod";

const apiKeyProviderSchema = z.enum(["jira", "github", "slack"]);

type ApiKeyProvider = "jira" | "github" | "slack";

const isApiKeyProvider = (value: string): value is ApiKeyProvider =>
  value === "jira" || value === "github" || value === "slack";

// Type guard helpers to extract error properties without type assertions
const getErrorStatusCode = (error: unknown): number | undefined => {
  if (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
};

const getErrorCode = (error: unknown): string | undefined => {
  if (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return undefined;
};

const jiraApiKeyInputSchema = z.object({
  provider: z.literal("jira"),
  host: z.string().url(),
  email: z.string().email(),
  apiKey: z.string().min(1),
});

const validateJiraCredentials = async (
  host: string,
  email: string,
  apiToken: string
): Promise<void> => {
  const normalizedHost = host.endsWith("/") ? host.slice(0, -1) : host;

  const jiraClient = new Version3Client({
    host: normalizedHost,
    authentication: {
      basic: { email, apiToken },
    },
  });

  const currentUser = await jiraClient.myself
    .getCurrentUser()
    .catch((error: unknown) => {
      const statusText = match(getErrorStatusCode(error))
        .with(401, () => "Invalid email or API token")
        .with(403, () => "API token lacks required permissions")
        .with(404, () => "Invalid Jira host URL")
        .otherwise(
          (status: number | undefined) =>
            `Request failed with status ${status ?? "unknown"}`
        );
      throw new Error(statusText);
    });

  // Verify the email matches the account
  if (currentUser.emailAddress?.toLowerCase() !== email.toLowerCase()) {
    throw new Error(
      "Email does not match the Jira account associated with this API token"
    );
  }
};

const githubApiKeyInputSchema = z.object({
  provider: z.literal("github"),
  apiKey: z.string().min(1),
});

interface GitHubUserInfo {
  login: string;
  userId: number;
  email: string | null;
}

const fetchGitHubUserInfo = async (token: string): Promise<GitHubUserInfo> => {
  const octokit = new Octokit({ auth: token });

  const response = await octokit.users
    .getAuthenticated()
    .catch((error: unknown) => {
      const statusText = match(getErrorStatusCode(error))
        .with(401, () => "Invalid Personal Access Token")
        .with(403, () => "Token lacks required permissions")
        .otherwise(
          (status: number | undefined) =>
            `Request failed with status ${status ?? "unknown"}`
        );
      throw new Error(statusText);
    });

  return {
    login: response.data.login,
    userId: response.data.id,
    email: response.data.email ?? null,
  };
};

const slackApiKeyInputSchema = z.object({
  provider: z.literal("slack"),
  botToken: z.string().min(1),
});

interface SlackBotInfo {
  teamId: string;
  teamName: string;
  botUserId: string;
}

const fetchSlackBotInfo = async (botToken: string): Promise<SlackBotInfo> => {
  const slackClient = new WebClient(botToken);

  const authResult = await slackClient.auth.test().catch((error: unknown) => {
    const errorMessage = match(getErrorCode(error))
      .with("invalid_auth", () => "Invalid bot token")
      .with("token_revoked", () => "Token has been revoked")
      .otherwise((code: string | undefined) => code ?? "Authentication failed");
    throw new Error(errorMessage);
  });

  if (!authResult.ok) {
    throw new Error(authResult.error ?? "Authentication failed");
  }

  if (!(authResult.team_id && authResult.team && authResult.user_id)) {
    throw new Error("Missing required fields in Slack response");
  }

  return {
    teamId: authResult.team_id,
    teamName: authResult.team,
    botUserId: authResult.user_id,
  };
};

const apiKeyInputSchema = z.discriminatedUnion("provider", [
  jiraApiKeyInputSchema,
  githubApiKeyInputSchema,
  slackApiKeyInputSchema,
]);

import { protectedProcedure, publicProcedure } from "../index";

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

const getGitHubOAuthToken = async (userId: string): Promise<string | null> => {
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
    return null;
  }

  return safeDecryptToken(githubAccount.accessToken);
};

const getGitHubApiKeyToken = async (
  organizationId: string
): Promise<string | null> => {
  const apiKeyRecord = await db.query.organizationApiKey.findFirst({
    where: and(
      eq(schema.organizationApiKey.organizationId, organizationId),
      eq(schema.organizationApiKey.provider, "github")
    ),
  });

  if (!apiKeyRecord?.apiKey) {
    return null;
  }

  return safeDecryptToken(apiKeyRecord.apiKey);
};

const getGitHubToken = async (
  userId: string,
  organizationId: string
): Promise<string> => {
  // Priority: Organization API Key > OAuth Token
  const apiKeyToken = await getGitHubApiKeyToken(organizationId);
  if (apiKeyToken) {
    return apiKeyToken;
  }

  const oauthToken = await getGitHubOAuthToken(userId);
  if (oauthToken) {
    return oauthToken;
  }

  throw new ORPCError("BAD_REQUEST", {
    message: "GitHub is not connected. Please connect via OAuth or API key.",
  });
};

const createGitHubClient = (token: string) =>
  new Octokit({
    auth: token,
  });

// Zod schema for GitHub error structure
const githubErrorSchema = z.object({
  status: z.number().optional(),
  message: z.string().optional(),
});

const extractGitHubErrorInfo = (
  error: unknown
): { statusCode: number | undefined; message: string } => {
  const parsed = githubErrorSchema.safeParse(error);
  if (!parsed.success) {
    return { statusCode: undefined, message: "GitHub request failed" };
  }
  return {
    statusCode: parsed.data.status,
    message: parsed.data.message ?? "GitHub request failed",
  };
};

const withGitHubErrorHandling = async <T>(
  action: () => Promise<T>
): Promise<T> => {
  const result = await ResultAsync.fromPromise(action(), (error) => error);

  if (result.isErr()) {
    const { statusCode, message } = extractGitHubErrorInfo(result.error);
    throw new ORPCError(
      statusCode === 401 || statusCode === 403 ? "UNAUTHORIZED" : "BAD_REQUEST",
      { message }
    );
  }

  return result.value;
};

const normalizeGitHubList = (entries: readonly string[]): readonly string[] =>
  [...new Set(entries)].toSorted((a, b) => a.localeCompare(b));

const safeDecryptToken = (token: string): string =>
  Result.fromThrowable(decrypt, () => undefined)(token).unwrapOr(token);

const stringArrayJsonSchema = z
  .string()
  .transform((value) => JSON.parse(value))
  .pipe(z.array(z.string()));

const parseJsonStringArray = (value: string | null): string[] => {
  if (!value) {
    return [];
  }

  const result = stringArrayJsonSchema.safeParse(value);
  return result.success ? result.data : [];
};

export const organizationRouter = {
  getAvailableOAuthProviders: publicProcedure.handler(() => ({
    slack: Boolean(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET),
    atlassian: Boolean(env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  })),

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
              allowedOrgs: parseJsonStringArray(settings.allowedOrgs),
              allowedRepos: parseJsonStringArray(settings.allowedRepos),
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
      const token = await getGitHubToken(
        context.session.user.id,
        input.organizationId
      );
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
      const token = await getGitHubToken(
        context.session.user.id,
        input.organizationId
      );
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

  getApiKeys: protectedProcedure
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

      const apiKeys = await db.query.organizationApiKey.findMany({
        where: eq(
          schema.organizationApiKey.organizationId,
          input.organizationId
        ),
      });

      return apiKeys
        .filter((key) => isApiKeyProvider(key.provider))
        .map((key) => ({
          provider: key.provider,
          configured: Boolean(key.apiKey),
          createdAt: key.createdAt,
          updatedAt: key.updatedAt,
        }));
    }),

  setApiKey: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        apiKey: apiKeyInputSchema,
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const { provider } = input.apiKey;

      // Validate credentials and encrypt
      const encryptedData = await getEncryptedApiKeyData(input.apiKey);

      const existing = await db.query.organizationApiKey.findFirst({
        where: and(
          eq(schema.organizationApiKey.organizationId, input.organizationId),
          eq(schema.organizationApiKey.provider, provider)
        ),
      });

      if (existing) {
        await db
          .update(schema.organizationApiKey)
          .set(encryptedData)
          .where(eq(schema.organizationApiKey.id, existing.id));
      } else {
        await db.insert(schema.organizationApiKey).values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          provider,
          ...encryptedData,
        });
      }

      // Sync Slack team ID to the organization so the bot can look up
      // the org when Slack events arrive with a team ID
      if (encryptedData.slackTeamInfo) {
        const { teamId, teamName, botUserId } = encryptedData.slackTeamInfo;
        await db
          .update(schema.organization)
          .set({
            slackTeamId: teamId,
            slackTeamName: teamName,
            slackBotUserId: botUserId,
          })
          .where(eq(schema.organization.id, input.organizationId));
      }

      return { success: true, provider };
    }),

  deleteApiKey: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        provider: apiKeyProviderSchema,
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      await db
        .delete(schema.organizationApiKey)
        .where(
          and(
            eq(schema.organizationApiKey.organizationId, input.organizationId),
            eq(schema.organizationApiKey.provider, input.provider)
          )
        );

      // Clear Slack team mapping from the organization when removing the key
      if (input.provider === "slack") {
        await db
          .update(schema.organization)
          .set({
            slackTeamId: null,
            slackTeamName: null,
            slackBotUserId: null,
          })
          .where(eq(schema.organization.id, input.organizationId));
      }

      return { success: true, provider: input.provider };
    }),
};

interface SlackTeamInfo {
  readonly teamId: string;
  readonly teamName: string | null;
  readonly botUserId: string | null;
}

interface EncryptedApiKeyData {
  apiKey: string;
  email: string | null;
  host: string | null;
  metadata: string | null;
  /** Present only for Slack — raw team info for updating the organization */
  slackTeamInfo?: SlackTeamInfo;
}

const getEncryptedApiKeyData = async (
  apiKey: z.infer<typeof apiKeyInputSchema>
): Promise<EncryptedApiKeyData> => {
  if (apiKey.provider === "jira") {
    // Validate credentials using the provided email
    const validationResult = await ResultAsync.fromPromise(
      validateJiraCredentials(apiKey.host, apiKey.email, apiKey.apiKey),
      (error) => (error instanceof Error ? error.message : "Unknown error")
    );

    if (validationResult.isErr()) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Invalid Jira credentials: ${validationResult.error}`,
      });
    }

    return {
      apiKey: encrypt(apiKey.apiKey),
      email: encrypt(apiKey.email),
      host: encrypt(apiKey.host),
      metadata: null,
    };
  }

  if (apiKey.provider === "github") {
    // Validate credentials and fetch user info from GitHub API
    const userInfoResult = await ResultAsync.fromPromise(
      fetchGitHubUserInfo(apiKey.apiKey),
      (error) => (error instanceof Error ? error.message : "Unknown error")
    );

    if (userInfoResult.isErr()) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Invalid GitHub credentials: ${userInfoResult.error}`,
      });
    }

    const { login, userId, email } = userInfoResult.value;

    return {
      apiKey: encrypt(apiKey.apiKey),
      email: email ? encrypt(email) : null,
      host: null,
      metadata: encrypt(JSON.stringify({ login, userId })),
    };
  }

  // slack - Validate credentials and fetch bot info from Slack API
  const botInfoResult = await ResultAsync.fromPromise(
    fetchSlackBotInfo(apiKey.botToken),
    (error) => (error instanceof Error ? error.message : "Unknown error")
  );

  if (botInfoResult.isErr()) {
    throw new ORPCError("BAD_REQUEST", {
      message: `Invalid Slack credentials: ${botInfoResult.error}`,
    });
  }

  const { teamId, teamName, botUserId } = botInfoResult.value;

  return {
    apiKey: encrypt(apiKey.botToken),
    email: null,
    host: null,
    metadata: encrypt(
      JSON.stringify({
        teamId,
        teamName,
        botUserId,
      })
    ),
    slackTeamInfo: { teamId, teamName, botUserId },
  };
};
