import type { db } from "@ticky-bot/db";
import { z } from "zod";

export const stringArraySchema = z.array(z.string());

export type DatabaseClient = typeof db;
export type DBClient = typeof db;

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

export type ApiKeyProviderId = "github" | "jira" | "slack";

export interface JiraApiKeyRecord {
  provider: "jira";
  host: string;
  email: string;
  apiKey: string;
}

export interface GitHubApiKeyRecord {
  provider: "github";
  apiKey: string;
  email: string | null;
  login: string;
  userId: number;
}

export interface SlackApiKeyRecord {
  provider: "slack";
  botToken: string;
  teamId: string;
  teamName: string;
  botUserId: string;
}

export type ApiKeyRecord =
  | JiraApiKeyRecord
  | GitHubApiKeyRecord
  | SlackApiKeyRecord;

export const isJiraApiKey = (
  record: ApiKeyRecord
): record is JiraApiKeyRecord => record.provider === "jira";

export const isGitHubApiKey = (
  record: ApiKeyRecord
): record is GitHubApiKeyRecord => record.provider === "github";

export const isSlackApiKey = (
  record: ApiKeyRecord
): record is SlackApiKeyRecord => record.provider === "slack";

export const isApiKeyProviderId = (value: string): value is ApiKeyProviderId =>
  value === "jira" || value === "github" || value === "slack";

export interface ApiKeyConfiguredStatus {
  provider: ApiKeyProviderId;
  configured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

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

export type AgentSessionStatus =
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface AgentSessionCreate {
  readonly id: string;
  readonly organizationId: string;
  readonly model?: string | undefined;
  readonly provider?: string | undefined;
  readonly slackChannelId?: string | undefined;
  readonly slackThreadTs?: string | undefined;
  readonly slackUserId?: string | undefined;
  readonly slackUserEmail?: string | undefined;
  readonly startedAt: Date;
}

export interface AgentSessionUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  readonly costMicrocents: number;
  readonly stepCount: number;
  readonly toolUsage?:
    | Record<
        string,
        {
          readonly total: number;
          readonly successful: number;
          readonly failed: number;
          readonly totalTime: number;
        }
      >
    | undefined;
}

export interface AgentSessionComplete extends AgentSessionUsage {
  readonly durationMs: number;
  readonly ticketKeys?: readonly string[] | undefined;
  readonly jiraHost?: string | undefined;
}

export interface DatabaseContext {
  getOrganizationBySlackTeam: (
    slackTeamId: string
  ) => Promise<OrganizationRecord | null>;
  getStandaloneOrganization: () => Promise<OrganizationRecord | null>;
  resolveOrganization: (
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
  getOrganizationApiKey: (
    organizationId: string,
    provider: ApiKeyProviderId
  ) => Promise<ApiKeyRecord | null>;
  getOrganizationApiKeysStatus: (
    organizationId: string
  ) => Promise<readonly ApiKeyConfiguredStatus[]>;
  // Agent session tracking
  createAgentSession: (data: AgentSessionCreate) => Promise<void>;
  completeAgentSession: (
    id: string,
    data: AgentSessionComplete
  ) => Promise<void>;
  failAgentSession: (
    id: string,
    errorMessage: string,
    usage?: AgentSessionUsage
  ) => Promise<void>;
  cancelAgentSession: (id: string, usage?: AgentSessionUsage) => Promise<void>;
  failOrphanedSessions: () => Promise<number>;
  // Global app settings
  getSlackAppToken: () => Promise<string | null>;
  getSlackSigningSecret: () => Promise<string | null>;
  getAISettings: () => Promise<{
    provider: "openrouter" | "openai";
    apiKey: string | null;
    model: string | null;
  }>;
  getOrgAISettings: (organizationId: string) => Promise<{
    provider: "openrouter" | "openai";
    apiKey: string | null;
    model: string | null;
  } | null>;
}
