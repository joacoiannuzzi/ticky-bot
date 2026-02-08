import { type DatabaseClient, schema } from "@ticky-bot/db";
import { decrypt } from "@ticky-bot/shared/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { Result } from "neverthrow";
import { parseStringArray } from "./parsers";
import type {
  OAuthAccountRecord,
  OAuthProviderId,
  OAuthTokenUpdate,
  OrganizationRecord,
  OrgSettingsRecord,
} from "./types";

const { account, member, organization, orgSetting } = schema;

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

  const getOrgSettings = async (
    slackTeamId: string
  ): Promise<OrgSettingsRecord | null> => {
    const org = await db.query.organization.findFirst({
      where: eq(organization.slackTeamId, slackTeamId),
    });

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

  return {
    getOrganizationBySlackTeam,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
  };
};

const safeDecryptToken = (
  token: string,
  decrypt: (ciphertext: string) => string
): string =>
  Result.fromThrowable(decrypt, () => undefined)(token).unwrapOr(token);
