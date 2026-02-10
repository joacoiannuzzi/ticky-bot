import {
  type DatabaseContext,
  isGitHubApiKey,
  isJiraApiKey,
  type OAuthAccountRecord,
} from "@bot/db";
import { createGitHubClient } from "@bot/github/client";
import {
  ConfiguredVersion3Client,
  createJiraClient,
  createJiraOAuthClient,
} from "@bot/jira/client-factory";
import type { BotConfig } from "@bot/types";
import { type AppError, createConfigError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { env } from "@ticky-bot/env/server";
import type { Version3Client } from "jira.js";
import { err, ok, ResultAsync } from "neverthrow";
import { z } from "zod";

const TOKEN_REFRESH_BUFFER_MS = 60_000;

const atlassianTokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_token: z.string().optional(),
  refresh_token_expires_in: z.number().optional(),
  scope: z.string().optional(),
});

const atlassianResourceSchema = z.object({
  id: z.string(),
  url: z.string(),
  name: z.string(),
  scopes: z.array(z.string()).optional(),
});

const atlassianResourcesSchema = z.array(atlassianResourceSchema);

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

const refreshAtlassianToken = (
  account: OAuthAccountRecord,
  db: DatabaseContext
): ResultAsync<OAuthAccountRecord, AppError> => {
  if (!account.refreshToken) {
    return ResultAsync.fromSafePromise(
      Promise.resolve(
        err(
          createConfigError(
            "Jira access token expired. Please reconnect Jira in the web dashboard."
          )
        )
      )
    ).andThen((r) => r);
  }

  if (!(env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET)) {
    return ResultAsync.fromSafePromise(
      Promise.resolve(
        err(
          createConfigError(
            "Jira OAuth credentials are missing. Set ATLASSIAN_CLIENT_ID and ATLASSIAN_CLIENT_SECRET."
          )
        )
      )
    ).andThen((r) => r);
  }

  const clientId = env.ATLASSIAN_CLIENT_ID;
  const clientSecret = env.ATLASSIAN_CLIENT_SECRET;
  const refreshToken = account.refreshToken;

  return ResultAsync.fromPromise(
    fetch("https://auth.atlassian.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "refresh_token",
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
      }),
    }),
    (error) =>
      createConfigError("Failed to call Atlassian token endpoint", error)
  )
    .andThen((response) => {
      if (!response.ok) {
        return ResultAsync.fromPromise(response.text(), () =>
          createConfigError("Failed to read Atlassian error response")
        ).andThen((errorText) =>
          err(createConfigError(`Failed to refresh Jira token: ${errorText}`))
        );
      }
      return ok(response);
    })
    .andThen((response) =>
      ResultAsync.fromPromise(response.json(), () =>
        createConfigError("Failed to parse Atlassian token response")
      )
    )
    .andThen((json) => {
      const parsed = atlassianTokenResponseSchema.safeParse(json);
      if (!parsed.success) {
        return err(createConfigError("Invalid Jira token refresh response."));
      }
      return ok(parsed.data);
    })
    .andThen((tokenResponse) => {
      const accessTokenExpiresAt = new Date(
        Date.now() + tokenResponse.expires_in * 1000
      );
      const newRefreshToken = tokenResponse.refresh_token ?? refreshToken;
      const refreshTokenExpiresAt = tokenResponse.refresh_token_expires_in
        ? new Date(Date.now() + tokenResponse.refresh_token_expires_in * 1000)
        : account.refreshTokenExpiresAt;

      return ResultAsync.fromPromise(
        db.updateOAuthAccountTokens(account.id, {
          accessToken: tokenResponse.access_token,
          refreshToken: newRefreshToken,
          accessTokenExpiresAt,
          refreshTokenExpiresAt,
          ...(tokenResponse.scope ? { scope: tokenResponse.scope } : {}),
        }),
        (error) =>
          createConfigError("Failed to update OAuth tokens in database", error)
      ).map(() => ({
        ...account,
        accessToken: tokenResponse.access_token,
        refreshToken: newRefreshToken,
        accessTokenExpiresAt,
        refreshTokenExpiresAt,
        scope: tokenResponse.scope ?? account.scope,
      }));
    });
};

interface AtlassianSiteInfo {
  resourceId: string;
  siteUrl: string;
}

const fetchAtlassianSiteInfo = (
  accessToken: string
): ResultAsync<AtlassianSiteInfo, AppError> =>
  ResultAsync.fromPromise(
    fetch("https://api.atlassian.com/oauth/token/accessible-resources", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    }),
    (error) => createConfigError("Failed to fetch Atlassian resources", error)
  )
    .andThen((response) => {
      if (!response.ok) {
        return ResultAsync.fromPromise(response.text(), () =>
          createConfigError("Failed to read Atlassian error response")
        ).andThen((errorText) =>
          err(createConfigError(`Failed to load Jira resources: ${errorText}`))
        );
      }
      return ok(response);
    })
    .andThen((response) =>
      ResultAsync.fromPromise(response.json(), () =>
        createConfigError("Failed to parse Atlassian resources response")
      )
    )
    .andThen((json) => {
      const parsed = atlassianResourcesSchema.safeParse(json);
      if (!parsed.success) {
        return err(createConfigError("Invalid Jira resources response."));
      }
      return ok(parsed.data);
    })
    .andThen((resources) => {
      // Find resource with Jira scope
      const jiraResource = resources.find((resource) =>
        resource.scopes?.some((scope) => scope.includes("jira"))
      );

      if (jiraResource) {
        return ok({ resourceId: jiraResource.id, siteUrl: jiraResource.url });
      }

      // Fall back to first resource
      if (resources[0]) {
        return ok({ resourceId: resources[0].id, siteUrl: resources[0].url });
      }

      return err(
        createConfigError("No Jira resources available for this account.")
      );
    });

export const createGitHubClientForTeam = (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext
): ResultAsync<Octokit, AppError> =>
  ResultAsync.fromPromise(db.getOrganizationBySlackTeam(teamId), (error) =>
    createConfigError("Failed to fetch organization", error)
  )
    .andThen((org) => {
      if (!org) {
        return ok({ oauthAccount: null, apiKey: null });
      }

      // Fetch OAuth account and API key in parallel
      return ResultAsync.combine([
        ResultAsync.fromPromise(
          db.getOrganizationOAuthAccount(org.id, "github"),
          (error) => createConfigError("Failed to fetch GitHub account", error)
        ),
        ResultAsync.fromPromise(
          db.getOrganizationApiKey(org.id, "github"),
          (error) => createConfigError("Failed to fetch GitHub API key", error)
        ),
      ]).map(([oauthAccount, apiKey]) => ({ oauthAccount, apiKey }));
    })
    .andThen(({ oauthAccount, apiKey }) => {
      // 1. OAuth account
      if (oauthAccount?.accessToken) {
        return ok(createGitHubClient(oauthAccount.accessToken));
      }

      // 2. Org API key
      if (apiKey && isGitHubApiKey(apiKey)) {
        return ok(createGitHubClient(apiKey.apiKey));
      }

      // 3. Env var fallback (single-workspace setup)
      if (config.github.token) {
        return ok(createGitHubClient(config.github.token));
      }

      return err(
        createConfigError(
          "GitHub is not configured. Set GITHUB_TOKEN environment variable or connect GitHub via the web dashboard."
        )
      );
    });

export interface JiraClientResult {
  client: Version3Client;
  siteUrl: string;
}

const jiraClientResultSchema = z.object({
  client: z.unknown(),
  siteUrl: z.string(),
});

const isJiraClientResult = (
  value: JiraClientResult | Version3Client
): value is JiraClientResult => jiraClientResultSchema.safeParse(value).success;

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

export const createJiraClientForTeam = (
  teamId: string,
  config: BotConfig,
  db: DatabaseContext,
  options: { forceRefresh?: boolean } = {}
): ResultAsync<JiraClientResult, AppError> =>
  ResultAsync.fromPromise(db.getOrganizationBySlackTeam(teamId), (error) =>
    createConfigError("Failed to fetch organization", error)
  )
    .andThen((org) => {
      if (!org) {
        return ok({ oauthAccount: null, apiKey: null });
      }

      // Fetch OAuth account and API key in parallel
      return ResultAsync.combine([
        ResultAsync.fromPromise(
          db.getOrganizationOAuthAccount(org.id, "atlassian"),
          (error) => createConfigError("Failed to fetch Jira account", error)
        ),
        ResultAsync.fromPromise(
          db.getOrganizationApiKey(org.id, "jira"),
          (error) => createConfigError("Failed to fetch Jira API key", error)
        ),
      ]).map(([oauthAccount, apiKey]) => ({ oauthAccount, apiKey }));
    })
    .andThen(({ oauthAccount, apiKey }) => {
      // 1. OAuth account
      if (oauthAccount) {
        const refreshedAccountResult = shouldRefreshToken(
          oauthAccount,
          options.forceRefresh ?? false
        )
          ? refreshAtlassianToken(oauthAccount, db)
          : ResultAsync.fromSafePromise(Promise.resolve(oauthAccount));

        return refreshedAccountResult.andThen((refreshedAccount) =>
          fetchAtlassianSiteInfo(refreshedAccount.accessToken).map(
            ({ resourceId, siteUrl }) => ({
              client: createJiraOAuthClient(
                resourceId,
                refreshedAccount.accessToken
              ),
              siteUrl,
            })
          )
        );
      }

      // 2. Org API key
      if (apiKey && isJiraApiKey(apiKey)) {
        return ok({
          client: createJiraClient(apiKey.host, apiKey.email, apiKey.apiKey),
          siteUrl: apiKey.host,
        });
      }

      // 3. Env var fallback (single-workspace setup)
      if (config.jira.basic) {
        return ok({
          client: createJiraClient(
            config.jira.basic.host,
            config.jira.basic.email,
            config.jira.basic.apiToken
          ),
          siteUrl: config.jira.basic.host,
        });
      }

      return err(
        createConfigError(
          "Jira is not configured. Set JIRA_HOST, JIRA_EMAIL, and JIRA_API_TOKEN environment variables or connect Jira via the web dashboard."
        )
      );
    });
