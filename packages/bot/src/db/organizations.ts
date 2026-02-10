import { type DatabaseClient, STANDALONE_ORG_ID, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { decrypt } from "@ticky-bot/shared/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { Result } from "neverthrow";
import { z } from "zod";
import { parseStringArray } from "./parsers";
import {
  type ApiKeyConfiguredStatus,
  type ApiKeyProviderId,
  type ApiKeyRecord,
  isApiKeyProviderId,
  type OAuthAccountRecord,
  type OAuthProviderId,
  type OAuthTokenUpdate,
  type OrganizationRecord,
  type OrgSettingsRecord,
} from "./types";

const { account, member, organization, organizationApiKey, orgSetting } =
  schema;

const isStandaloneMode = env.APP_MODE === "standalone";

const rolePriority: Record<string, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

const isOAuthProviderId = (value: unknown): value is OAuthProviderId =>
  value === "github" || value === "atlassian" || value === "slack";

const getRolePriority = (role: string | null): number => {
  if (!role) {
    return rolePriority.member ?? 2;
  }

  return rolePriority[role] ?? rolePriority.member ?? 2;
};

export const createOrganizationStore = (db: DatabaseClient) => {
  const getOrganizationBySlackTeam = async (
    slackTeamId: string
  ): Promise<OrganizationRecord | null> => {
    const result = await db.query.organization.findFirst({
      where: eq(organization.slackTeamId, slackTeamId),
    });

    if (!result) {
      return null;
    }

    return {
      id: result.id,
      name: result.name,
      slug: result.slug,
      slackTeamId: result.slackTeamId,
      slackTeamName: result.slackTeamName,
      slackBotToken: result.slackBotToken
        ? decrypt(result.slackBotToken)
        : null,
      slackBotUserId: result.slackBotUserId,
      createdAt: result.createdAt,
    };
  };

  const getStandaloneOrganization =
    async (): Promise<OrganizationRecord | null> => {
      if (!isStandaloneMode) {
        return null;
      }

      const result = await db.query.organization.findFirst({
        where: eq(organization.id, STANDALONE_ORG_ID),
      });

      if (!result) {
        return null;
      }

      return {
        id: result.id,
        name: result.name,
        slug: result.slug,
        slackTeamId: result.slackTeamId,
        slackTeamName: result.slackTeamName,
        slackBotToken: result.slackBotToken
          ? decrypt(result.slackBotToken)
          : null,
        slackBotUserId: result.slackBotUserId,
        createdAt: result.createdAt,
      };
    };

  /**
   * Resolve the organization for a given Slack team.
   * In standalone mode, always returns the standalone organization.
   * In multiple mode, looks up the organization by Slack team ID.
   */
  const resolveOrganization = (
    slackTeamId: string
  ): Promise<OrganizationRecord | null> =>
    isStandaloneMode
      ? getStandaloneOrganization()
      : getOrganizationBySlackTeam(slackTeamId);

  const getOrgSettings = async (
    slackTeamId: string
  ): Promise<OrgSettingsRecord | null> => {
    const org = await resolveOrganization(slackTeamId);

    if (!org) {
      return null;
    }

    const settings = await db.query.orgSetting.findFirst({
      where: eq(orgSetting.organizationId, org.id),
    });

    if (!settings) {
      return null;
    }

    const allowedOrgsResult = settings.allowedOrgs
      ? parseStringArray(settings.allowedOrgs, "allowedOrgs")
      : null;
    const allowedReposResult = settings.allowedRepos
      ? parseStringArray(settings.allowedRepos, "allowedRepos")
      : null;

    return {
      organizationId: settings.organizationId,
      allowedOrgs: allowedOrgsResult?.isOk() ? allowedOrgsResult.value : [],
      allowedRepos: allowedReposResult?.isOk() ? allowedReposResult.value : [],
      updatedAt: settings.updatedAt,
    };
  };

  const getOrganizationOAuthAccount = async (
    organizationId: string,
    providerId: OAuthProviderId
  ): Promise<OAuthAccountRecord | null> => {
    const members = await db.query.member.findMany({
      where: eq(member.organizationId, organizationId),
    });

    if (members.length === 0) {
      return null;
    }

    const memberRoles = new Map(
      members.map((orgMember) => [orgMember.userId, orgMember.role])
    );
    const memberIds = members.map((orgMember) => orgMember.userId);

    const accounts = await db.query.account.findMany({
      where: and(
        eq(account.providerId, providerId),
        inArray(account.userId, memberIds)
      ),
    });

    const initialSelection: {
      account: (typeof accounts)[number] | null;
      priority: number;
      updatedAt: Date;
    } = {
      account: null,
      priority: Number.POSITIVE_INFINITY,
      updatedAt: new Date(0),
    };

    const selection = accounts.reduce((current, linkedAccount) => {
      if (!linkedAccount.accessToken) {
        return current;
      }

      const rolePriorityValue = getRolePriority(
        memberRoles.get(linkedAccount.userId) ?? null
      );
      const updatedAt = linkedAccount.updatedAt ?? new Date(0);
      const shouldReplace =
        rolePriorityValue < current.priority ||
        (rolePriorityValue === current.priority &&
          updatedAt > current.updatedAt);

      return shouldReplace
        ? {
            account: linkedAccount,
            priority: rolePriorityValue,
            updatedAt,
          }
        : current;
    }, initialSelection);

    if (!selection.account?.accessToken) {
      return null;
    }

    const accountProviderId = selection.account.providerId;
    if (!isOAuthProviderId(accountProviderId)) {
      return null;
    }

    const accessToken = safeDecryptToken(
      selection.account.accessToken,
      decrypt
    );
    const refreshToken = selection.account.refreshToken
      ? safeDecryptToken(selection.account.refreshToken, decrypt)
      : null;

    return {
      id: selection.account.id,
      userId: selection.account.userId,
      providerId: accountProviderId,
      accountId: selection.account.accountId,
      accessToken,
      refreshToken,
      accessTokenExpiresAt: selection.account.accessTokenExpiresAt,
      refreshTokenExpiresAt: selection.account.refreshTokenExpiresAt,
      scope: selection.account.scope,
    };
  };

  const updateOAuthAccountTokens = async (
    accountId: string,
    updates: OAuthTokenUpdate
  ): Promise<void> => {
    const { encrypt } = await import("@ticky-bot/shared/crypto");
    const updateData = {
      accessToken: encrypt(updates.accessToken),
      ...(updates.refreshToken !== undefined && {
        refreshToken: updates.refreshToken
          ? encrypt(updates.refreshToken)
          : null,
      }),
      ...(updates.accessTokenExpiresAt !== undefined && {
        accessTokenExpiresAt: updates.accessTokenExpiresAt,
      }),
      ...(updates.refreshTokenExpiresAt !== undefined && {
        refreshTokenExpiresAt: updates.refreshTokenExpiresAt,
      }),
      ...(updates.scope !== undefined && {
        scope: updates.scope,
      }),
    };

    await db.update(account).set(updateData).where(eq(account.id, accountId));
  };

  const githubMetadataSchema = z.object({
    login: z.string(),
    userId: z.number(),
  });

  const slackMetadataSchema = z.object({
    teamId: z.string(),
    teamName: z.string(),
    botUserId: z.string(),
  });

  const parseMetadata = <T>(
    metadata: string | null,
    schema: z.ZodType<T>
  ): T | null => {
    if (!metadata) {
      return null;
    }
    const decrypted = safeDecryptToken(metadata, decrypt);
    const parseResult = Result.fromThrowable(
      () => JSON.parse(decrypted),
      () => undefined
    );
    const jsonResult = parseResult();
    if (jsonResult.isErr()) {
      return null;
    }
    const validationResult = schema.safeParse(jsonResult.value);
    return validationResult.success ? validationResult.data : null;
  };

  const getOrganizationApiKey = async (
    organizationId: string,
    provider: ApiKeyProviderId
  ): Promise<ApiKeyRecord | null> => {
    const result = await db.query.organizationApiKey.findFirst({
      where: and(
        eq(organizationApiKey.organizationId, organizationId),
        eq(organizationApiKey.provider, provider)
      ),
    });

    if (!result?.apiKey) {
      return null;
    }

    const decryptedApiKey = safeDecryptToken(result.apiKey, decrypt);

    if (provider === "jira") {
      if (!(result.email && result.host)) {
        return null;
      }
      return {
        provider: "jira",
        host: safeDecryptToken(result.host, decrypt),
        email: safeDecryptToken(result.email, decrypt),
        apiKey: decryptedApiKey,
      };
    }

    if (provider === "github") {
      const metadata = parseMetadata(result.metadata, githubMetadataSchema);
      if (!metadata) {
        return null;
      }
      return {
        provider: "github",
        apiKey: decryptedApiKey,
        email: result.email ? safeDecryptToken(result.email, decrypt) : null,
        login: metadata.login,
        userId: metadata.userId,
      };
    }

    // slack
    const metadata = parseMetadata(result.metadata, slackMetadataSchema);
    if (!metadata) {
      return null;
    }
    return {
      provider: "slack",
      botToken: decryptedApiKey,
      teamId: metadata.teamId,
      teamName: metadata.teamName,
      botUserId: metadata.botUserId,
    };
  };

  const getOrganizationApiKeysStatus = async (
    organizationId: string
  ): Promise<readonly ApiKeyConfiguredStatus[]> => {
    const results = await db.query.organizationApiKey.findMany({
      where: eq(organizationApiKey.organizationId, organizationId),
    });

    return results.flatMap((result): readonly ApiKeyConfiguredStatus[] => {
      if (!isApiKeyProviderId(result.provider)) {
        return [];
      }
      return [
        {
          provider: result.provider,
          configured: Boolean(result.apiKey),
          createdAt: result.createdAt,
          updatedAt: result.updatedAt,
        },
      ];
    });
  };

  return {
    getOrganizationBySlackTeam,
    getStandaloneOrganization,
    resolveOrganization,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
    getOrganizationApiKey,
    getOrganizationApiKeysStatus,
  };
};

const safeDecryptToken = (
  token: string,
  decrypt: (ciphertext: string) => string
): string =>
  Result.fromThrowable(decrypt, () => undefined)(token).unwrapOr(token);
