import type { DatabaseContext, OAuthAccountRecord } from "@bot/db";
import { createGitHubClient } from "@bot/github/client";
import {
  ConfiguredVersion3Client,
  createJiraClient,
  createJiraOAuthClient,
} from "@bot/jira/client-factory";
import type { BotConfig } from "@bot/types";
import type { Octokit } from "@octokit/rest";
import { env } from "@ticky-bot/env/server";
import type { Version3Client } from "jira.js";

const TOKEN_REFRESH_BUFFER_MS = 60_000;

const shouldRefreshToken = (
  account: OAuthAccountRecord,
  forceRefresh: boolean
): boolean => {
  if (forceRefresh) {
    return true;
  }

  if (!account.accessTokenExpiresAt) {
    return false;
  }

  return (
    account.accessTokenExpiresAt.getTime() <=
    Date.now() + TOKEN_REFRESH_BUFFER_MS
  );
};

interface AtlassianTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  scope?: string;
}

const refreshAtlassianToken = async (
  account: OAuthAccountRecord,
  db: DatabaseContext
): Promise<OAuthAccountRecord> => {
  if (!account.refreshToken) {
    throw new Error(
      "Jira access token expired. Please reconnect Jira in the web dashboard."
    );
  }

  if (!(env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET)) {
    throw new Error(
      "Jira OAuth credentials are missing. Set ATLASSIAN_CLIENT_ID and ATLASSIAN_CLIENT_SECRET."
    );
  }

  const response = await fetch("https://auth.atlassian.com/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      grant_type: "refresh_token",
      client_id: env.ATLASSIAN_CLIENT_ID,
      client_secret: env.ATLASSIAN_CLIENT_SECRET,
      refresh_token: account.refreshToken,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to refresh Jira token: ${errorText}`);
  }

  const tokenResponse = (await response.json()) as AtlassianTokenResponse;

  if (!(tokenResponse.access_token && tokenResponse.expires_in)) {
    throw new Error("Jira token refresh response missing access token.");
  }

  const accessTokenExpiresAt = new Date(
    Date.now() + tokenResponse.expires_in * 1000
  );
  const refreshToken = tokenResponse.refresh_token ?? account.refreshToken;
  const refreshTokenExpiresAt = tokenResponse.refresh_token_expires_in
    ? new Date(Date.now() + tokenResponse.refresh_token_expires_in * 1000)
    : account.refreshTokenExpiresAt;

  await db.updateOAuthAccountTokens(account.id, {
    accessToken: tokenResponse.access_token,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
    ...(tokenResponse.scope ? { scope: tokenResponse.scope } : {}),
  });

  return {
    ...account,
    accessToken: tokenResponse.access_token,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
    scope: tokenResponse.scope ?? account.scope,
  };
};

interface AtlassianResource {
  id: string;
  url: string;
  name: string;
  scopes?: string[];
}

interface AtlassianSiteInfo {
  resourceId: string;
  siteUrl: string;
}

const fetchAtlassianSiteInfo = async (
  accessToken: string
): Promise<AtlassianSiteInfo> => {
  const response = await fetch(
    "https://api.atlassian.com/oauth/token/accessible-resources",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to load Jira resources: ${errorText}`);
  }

  const resources = (await response.json()) as AtlassianResource[];

  for (const resource of resources) {
    if (resource.scopes?.some((scope) => scope.includes("jira"))) {
      return { resourceId: resource.id, siteUrl: resource.url };
    }
  }

  if (resources[0]) {
    return { resourceId: resources[0].id, siteUrl: resources[0].url };
  }

  throw new Error("No Jira resources available for this account.");
};

export const createGitHubClientForTeam = async (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext
): Promise<Octokit> => {
  // First, check if we have an environment token configured
  if (config.github.token) {
    return createGitHubClient(config.github.token);
  }

  // Check if this workspace is linked to an organization
  const org = await db.getOrganizationBySlackTeam(teamId);
  if (!org) {
    throw new Error(
      "This Slack workspace is not linked to an organization. Please configure via the web dashboard."
    );
  }

  const account = await db.getOrganizationOAuthAccount(org.id, "github");
  if (!account) {
    throw new Error(
      "GitHub is not configured for this organization. Please connect GitHub via the web dashboard."
    );
  }

  return createGitHubClient(account.accessToken);
};

export interface JiraClientResult {
  client: Version3Client;
  siteUrl: string;
}

const isJiraClientResult = (
  value: JiraClientResult | Version3Client
): value is JiraClientResult =>
  typeof (value as JiraClientResult).client !== "undefined" &&
  typeof (value as JiraClientResult).siteUrl === "string";

const getClientHost = (client: Version3Client): string => {
  if (client instanceof ConfiguredVersion3Client) {
    return client.getConfig().host ?? "";
  }
  return "";
};

export const normalizeJiraClientResult = (
  jiraClient: JiraClientResult | Version3Client,
  fallbackSiteUrl?: string
): JiraClientResult => {
  if (isJiraClientResult(jiraClient)) {
    return jiraClient;
  }

  return {
    client: jiraClient,
    siteUrl: fallbackSiteUrl ?? getClientHost(jiraClient),
  };
};

export const createJiraClientForTeam = async (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext,
  options: { forceRefresh?: boolean } = {}
): Promise<JiraClientResult> => {
  // First, check if we have environment-based Jira configuration
  if (config.jira.basic) {
    return {
      client: createJiraClient(
        config.jira.basic.host,
        config.jira.basic.email,
        config.jira.basic.apiToken
      ),
      siteUrl: config.jira.basic.host,
    };
  }

  // Check if this workspace is linked to an organization
  const org = await db.getOrganizationBySlackTeam(teamId);
  if (!org) {
    throw new Error(
      "This Slack workspace is not linked to an organization. Please configure via the web dashboard."
    );
  }

  const account = await db.getOrganizationOAuthAccount(org.id, "atlassian");
  if (!account) {
    throw new Error(
      "Jira is not configured for this organization. Please connect Jira via the web dashboard."
    );
  }

  const refreshedAccount = shouldRefreshToken(
    account,
    options.forceRefresh ?? false
  )
    ? await refreshAtlassianToken(account, db)
    : account;

  const { resourceId, siteUrl } = await fetchAtlassianSiteInfo(
    refreshedAccount.accessToken
  );

  return {
    client: createJiraOAuthClient(resourceId, refreshedAccount.accessToken),
    siteUrl,
  };
};
