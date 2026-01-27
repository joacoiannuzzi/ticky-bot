import type { db } from "@ticky-bot/db";
import { z } from "zod";

export const stringArraySchema = z.array(z.string());

export type DatabaseClient = typeof db;

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  slackTeamId: string | null;
  slackTeamName: string | null;
  slackBotToken: string | null;
  slackBotUserId: string | null;
  createdAt: Date;
}

export interface OrgSettingsRecord {
  organizationId: string;
  allowedOrgs: string[];
  allowedRepos: string[];
  updatedAt: Date;
}

export type OAuthProviderId = "github" | "atlassian" | "slack";

export interface OAuthAccountRecord {
  id: string;
  userId: string;
  providerId: OAuthProviderId;
  accountId: string;
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  scope: string | null;
}

export interface OAuthTokenUpdate {
  accessToken: string;
  refreshToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  refreshTokenExpiresAt?: Date | null;
  scope?: string | null;
}

export interface DatabaseContext {
  getOrganizationBySlackTeam: (
    slackTeamId: string
  ) => Promise<OrganizationRecord | null>;
  getOrgSettings: (slackTeamId: string) => Promise<OrgSettingsRecord | null>;
  getOrganizationOAuthAccount: (
    organizationId: string,
    providerId: OAuthProviderId
  ) => Promise<OAuthAccountRecord | null>;
  updateOAuthAccountTokens: (
    accountId: string,
    updates: OAuthTokenUpdate
  ) => Promise<void>;
  isAgentCancelled: (
    organizationId: string,
    threadTs: string,
    channelId: string
  ) => Promise<boolean>;
  markAgentCancelled: (
    organizationId: string,
    threadTs: string,
    channelId: string
  ) => Promise<void>;
  clearAgentCancellation: (
    organizationId: string,
    threadTs: string,
    channelId: string
  ) => Promise<void>;
}
