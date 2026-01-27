/**
 * Database context using shared @ticky-bot/db package
 */

import { db } from "@ticky-bot/db";
import { createAgentCancellationStore } from "./agent-cancellations";
import { createOrganizationStore } from "./organizations";
import type { DatabaseContext } from "./types";

export const createDatabaseContext = (): DatabaseContext => {
  const {
    getOrganizationBySlackTeam,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
  } = createOrganizationStore(db);
  const { isAgentCancelled, markAgentCancelled, clearAgentCancellation } =
    createAgentCancellationStore(db);

  return {
    getOrganizationBySlackTeam,
    getOrgSettings,
    getOrganizationOAuthAccount,
    updateOAuthAccountTokens,
    isAgentCancelled,
    markAgentCancelled,
    clearAgentCancellation,
  };
};

export type {
  DatabaseContext,
  OAuthAccountRecord,
  OAuthProviderId,
  OAuthTokenUpdate,
  OrganizationRecord,
  OrgSettingsRecord,
} from "./types";
