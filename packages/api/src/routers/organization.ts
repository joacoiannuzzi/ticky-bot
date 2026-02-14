import { Octokit } from "@octokit/rest";
import { ORPCError } from "@orpc/server";
import { WebClient } from "@slack/web-api";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { and, eq } from "drizzle-orm";
import { Version3Client } from "jira.js";
import { err, ok, Result, ResultAsync } from "neverthrow";
import { match } from "ts-pattern";
import z from "zod";

const apiKeyProviderSchema = z.enum(["jira", "github", "slack"]);
const aiProviderSchema = z.enum(["openrouter", "openai"]);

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

const validateJiraCredentials = (
  host: string,
  email: string,
  apiToken: string
): ResultAsync<void, string> => {
  const normalizedHost = host.endsWith("/") ? host.slice(0, -1) : host;

  const jiraClient = new Version3Client({
    host: normalizedHost,
    authentication: {
      basic: { email, apiToken },
    },
  });

  return ResultAsync.fromPromise(
    jiraClient.myself.getCurrentUser(),
    (error: unknown) =>
      match(getErrorStatusCode(error))
        .with(401, () => "Invalid email or API token")
        .with(403, () => "API token lacks required permissions")
        .with(404, () => "Invalid Jira host URL")
        .otherwise(
          (status: number | undefined) =>
            `Request failed with status ${status ?? "unknown"}`
        )
  ).andThen((currentUser) => {
    if (currentUser.emailAddress?.toLowerCase() !== email.toLowerCase()) {
      return err(
        "Email does not match the Jira account associated with this API token"
      );
    }
    return ok(undefined);
  });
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

const fetchGitHubUserInfo = (
  token: string
): ResultAsync<GitHubUserInfo, string> => {
  const octokit = new Octokit({ auth: token });

  return ResultAsync.fromPromise(
    octokit.users.getAuthenticated(),
    (error: unknown) =>
      match(getErrorStatusCode(error))
        .with(401, () => "Invalid Personal Access Token")
        .with(403, () => "Token lacks required permissions")
        .otherwise(
          (status: number | undefined) =>
            `Request failed with status ${status ?? "unknown"}`
        )
  ).map((response) => ({
    login: response.data.login,
    userId: response.data.id,
    email: response.data.email ?? null,
  }));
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

const fetchSlackBotInfo = (
  botToken: string
): ResultAsync<SlackBotInfo, string> => {
  const slackClient = new WebClient(botToken);

  return ResultAsync.fromPromise(slackClient.auth.test(), (error: unknown) =>
    match(getErrorCode(error))
      .with("invalid_auth", () => "Invalid bot token")
      .with("token_revoked", () => "Token has been revoked")
      .otherwise((code: string | undefined) => code ?? "Authentication failed")
  ).andThen((authResult) => {
    if (!authResult.ok) {
      return err(authResult.error ?? "Authentication failed");
    }
    if (!(authResult.team_id && authResult.team && authResult.user_id)) {
      return err("Missing required fields in Slack response");
    }
    return ok({
      teamId: authResult.team_id,
      teamName: authResult.team,
      botUserId: authResult.user_id,
    });
  });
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
  // Priority: OAuth Token > Organization API Key > Env Token (standalone)
  const oauthToken = await getGitHubOAuthToken(userId);
  if (oauthToken) {
    return oauthToken;
  }

  const apiKeyToken = await getGitHubApiKeyToken(organizationId);
  if (apiKeyToken) {
    return apiKeyToken;
  }

  // In standalone mode, fall back to the GITHUB_TOKEN env variable
  if (env.APP_MODE === "standalone" && env.GITHUB_TOKEN) {
    return env.GITHUB_TOKEN;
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

      const parsedSettings = settings
        ? {
            allowedOrgs: parseJsonStringArray(settings.allowedOrgs),
            allowedRepos: parseJsonStringArray(settings.allowedRepos),
            updatedAt: settings.updatedAt,
          }
        : null;

      const envOrgs =
        env.APP_MODE === "standalone" && env.GITHUB_ORGS
          ? env.GITHUB_ORGS.split(",")
              .map((o) => o.trim())
              .filter(Boolean)
          : [];
      const envRepos =
        env.APP_MODE === "standalone" && env.GITHUB_REPOS
          ? env.GITHUB_REPOS.split(",")
              .map((r) => r.trim())
              .filter(Boolean)
          : [];

      return {
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          slackTeamId: org.slackTeamId,
          slackTeamName: org.slackTeamName,
          slackBotUserId: org.slackBotUserId,
        },
        settings: parsedSettings,
        envGithubOrgs: envOrgs,
        envGithubRepos: envRepos,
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

      const dbResults = apiKeys
        .filter((key) => isApiKeyProvider(key.provider))
        .map((key) => ({
          provider: key.provider,
          configured: Boolean(key.apiKey),
          source: "database" as const,
          createdAt: key.createdAt,
          updatedAt: key.updatedAt,
        }));

      // In standalone mode, also report env-configured keys
      if (env.APP_MODE === "standalone") {
        const dbProviders = new Set(
          dbResults.filter((r) => r.configured).map((r) => r.provider)
        );

        const now = new Date();

        const envProviders: ReadonlyArray<{
          provider: ApiKeyProvider;
          hasEnv: boolean;
        }> = [
          {
            provider: "jira",
            hasEnv: Boolean(
              env.JIRA_HOST && env.JIRA_EMAIL && env.JIRA_API_TOKEN
            ),
          },
          { provider: "github", hasEnv: Boolean(env.GITHUB_TOKEN) },
          { provider: "slack", hasEnv: Boolean(env.SLACK_BOT_TOKEN) },
        ];

        const envKeys = envProviders
          .filter((ep) => ep.hasEnv && !dbProviders.has(ep.provider))
          .map((ep) => ({
            provider: ep.provider,
            configured: true,
            source: "env" as const,
            createdAt: now,
            updatedAt: now,
          }));

        return [...dbResults, ...envKeys];
      }

      return dbResults;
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

      // Clear GitHub org/repo access settings when removing the GitHub key
      if (input.provider === "github") {
        await db
          .update(schema.orgSetting)
          .set({ allowedOrgs: null, allowedRepos: null })
          .where(eq(schema.orgSetting.organizationId, input.organizationId));
      }

      return { success: true, provider: input.provider };
    }),

  getAISettings: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const settings = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, input.organizationId),
      });

      const apiKey = settings?.aiApiKey
        ? safeDecryptToken(settings.aiApiKey)
        : null;

      return {
        provider: aiProviderSchema
          .catch("openrouter")
          .parse(settings?.aiProvider),
        apiKeyConfigured: Boolean(apiKey),
        model: settings?.aiModel ?? null,
      };
    }),

  setAISettings: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        provider: aiProviderSchema.optional(),
        apiKey: z.string().min(1).optional(),
        model: z.string().min(1).optional(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const updateData = {
        ...(input.provider !== undefined && { aiProvider: input.provider }),
        ...(input.apiKey !== undefined && { aiApiKey: encrypt(input.apiKey) }),
        ...(input.model !== undefined && { aiModel: input.model }),
      };

      const existing = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, input.organizationId),
      });

      if (existing) {
        await db
          .update(schema.orgSetting)
          .set(updateData)
          .where(eq(schema.orgSetting.organizationId, input.organizationId));
      } else {
        await db.insert(schema.orgSetting).values({
          organizationId: input.organizationId,
          ...updateData,
        });
      }

      return { success: true };
    }),

  deleteAISettings: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        apiKey: z.boolean().optional(),
        model: z.boolean().optional(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgAdmin(context.session.user.id, input.organizationId);

      const updateData = {
        ...(input.apiKey && { aiApiKey: null }),
        ...(input.model && { aiModel: null }),
      };

      await db
        .update(schema.orgSetting)
        .set(updateData)
        .where(eq(schema.orgSetting.organizationId, input.organizationId));

      return { success: true };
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
    const validationResult = await validateJiraCredentials(
      apiKey.host,
      apiKey.email,
      apiKey.apiKey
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
    const userInfoResult = await fetchGitHubUserInfo(apiKey.apiKey);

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
  const botInfoResult = await fetchSlackBotInfo(apiKey.botToken);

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
