import { type db, schema } from "@ticky-bot/db";
import { decrypt } from "@ticky-bot/shared/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { parseStringArray } from "./parsers";
import type {
  OAuthAccountRecord,
  OAuthProviderId,
  OAuthTokenUpdate,
  OrganizationRecord,
  OrgSettingsRecord,
} from "./types";

const { account, member, organization, orgSetting } = schema;

type DatabaseClient = typeof db;

const rolePriority: Record<string, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

const getRolePriority = (role: string | null): number => {
  if (!role) {
    return rolePriority.member ?? 2;
  }

  return rolePriority[role] ?? rolePriority.member ?? 2;
};

export const createOrganizationStore = (_db: DatabaseClient) => {
  const getOrganizationBySlackTeam = async (
    slackTeamId: string
  ): Promise<OrganizationRecord | null> => {
    const result = await _db.query.organization.findFirst({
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
    const org = await _db.query.organization.findFirst({
      where: eq(organization.slackTeamId, slackTeamId),
    });

    if (!org) {
      return null;
    }

    const settings = await _db.query.orgSetting.findFirst({
      where: eq(orgSetting.organizationId, org.id),
    });

    if (!settings) {
      return null;
    }

    return {
      organizationId: settings.organizationId,
      allowedOrgs: settings.allowedOrgs
        ? parseStringArray(settings.allowedOrgs, "allowedOrgs")
        : [],
      allowedRepos: settings.allowedRepos
        ? parseStringArray(settings.allowedRepos, "allowedRepos")
        : [],
      updatedAt: settings.updatedAt,
    };
  };

  const getOrganizationOAuthAccount = async (
    organizationId: string,
    providerId: OAuthProviderId
  ): Promise<OAuthAccountRecord | null> => {
    const members = await _db.query.member.findMany({
      where: eq(member.organizationId, organizationId),
    });

    if (members.length === 0) {
      return null;
    }

    const memberRoles = new Map(
      members.map((orgMember) => [orgMember.userId, orgMember.role])
    );
    const memberIds = members.map((orgMember) => orgMember.userId);

    const accounts = await _db.query.account.findMany({
      where: and(
        eq(account.providerId, providerId),
        inArray(account.userId, memberIds)
      ),
    });

    let selectedAccount: (typeof accounts)[number] | null = null;
    let selectedPriority = Number.POSITIVE_INFINITY;
    let selectedUpdatedAt = new Date(0);

    for (const linkedAccount of accounts) {
      if (!linkedAccount.accessToken) {
        continue;
      }

      const rolePriorityValue = getRolePriority(
        memberRoles.get(linkedAccount.userId) ?? null
      );
      const updatedAt = linkedAccount.updatedAt ?? new Date(0);

      if (
        rolePriorityValue < selectedPriority ||
        (rolePriorityValue === selectedPriority &&
          updatedAt > selectedUpdatedAt)
      ) {
        selectedAccount = linkedAccount;
        selectedPriority = rolePriorityValue;
        selectedUpdatedAt = updatedAt;
      }
    }

    if (!selectedAccount?.accessToken) {
      return null;
    }

    const accessToken = safeDecryptToken(selectedAccount.accessToken, decrypt);
    const refreshToken = selectedAccount.refreshToken
      ? safeDecryptToken(selectedAccount.refreshToken, decrypt)
      : null;

    return {
      id: selectedAccount.id,
      userId: selectedAccount.userId,
      providerId: selectedAccount.providerId as OAuthProviderId,
      accountId: selectedAccount.accountId,
      accessToken,
      refreshToken,
      accessTokenExpiresAt: selectedAccount.accessTokenExpiresAt,
      refreshTokenExpiresAt: selectedAccount.refreshTokenExpiresAt,
      scope: selectedAccount.scope,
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

    await _db.update(account).set(updateData).where(eq(account.id, accountId));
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
): string => {
  try {
    return decrypt(token);
  } catch {
    return token;
  }
};
