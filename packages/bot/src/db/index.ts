/**
 * Database context using shared @ticky-bot/db package
 */

import { db } from "@ticky-bot/db";
import { createAgentCancellationStore } from "./agent-cancellations";
import { createAgentSessionStore } from "./agent-sessions";
import { createAppSettingsStore } from "./app-settings";
import { createOrganizationStore } from "./organizations";
import type { DatabaseContext } from "./types";

export const createDatabaseContext = (): DatabaseContext => {
  const {
    getOrganizationBySlackTeam,
    getStandaloneOrganization,
    resolveOrganization,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
    getOrganizationApiKey,
    getOrganizationApiKeysStatus,
  } = createOrganizationStore(db);
  const { isAgentCancelled, markAgentCancelled, clearAgentCancellation } =
    createAgentCancellationStore(db);
  const {
    createAgentSession,
    completeAgentSession,
    failAgentSession,
    cancelAgentSession,
    failOrphanedSessions,
  } = createAgentSessionStore(db);
  const {
    getSlackAppToken,
    getSlackSigningSecret,
    getAISettings,
    getOrgAISettings,
  } = createAppSettingsStore(db);

  return {
    getOrganizationBySlackTeam,
    getStandaloneOrganization,
    resolveOrganization,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
    getOrganizationApiKey,
    getOrganizationApiKeysStatus,
    isAgentCancelled,
    markAgentCancelled,
    clearAgentCancellation,
    createAgentSession,
    completeAgentSession,
    failAgentSession,
    cancelAgentSession,
    failOrphanedSessions,
    getSlackAppToken,
    getSlackSigningSecret,
    getAISettings,
    getOrgAISettings,
  };
};

export type {
  AgentSessionComplete,
  AgentSessionCreate,
  AgentSessionStatus,
  ApiKeyConfiguredStatus,
  ApiKeyProviderId,
  ApiKeyRecord,
  DatabaseContext,
  GitHubApiKeyRecord,
  JiraApiKeyRecord,
  OAuthAccountRecord,
  OAuthProviderId,
  OAuthTokenUpdate,
  OrganizationRecord,
  OrgSettingsRecord,
  SlackApiKeyRecord,
} from "./types";
export {
  isApiKeyProviderId,
  isGitHubApiKey,
  isJiraApiKey,
  isSlackApiKey,
} from "./types";
