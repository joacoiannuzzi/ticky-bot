import { Octokit } from "@octokit/rest";
import { ORPCError } from "@orpc/server";
import { WebClient } from "@slack/web-api";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { Version3Client } from "jira.js";
import { err, ok, Result, ResultAsync } from "neverthrow";
import { match } from "ts-pattern";
import z from "zod";

// Type guard helpers to extract error properties without type assertions
export const getErrorStatusCode = (error: unknown): number | undefined => {
  if (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
};

export const getErrorCode = (error: unknown): string | undefined => {
  if (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return undefined;
};

export const jiraApiKeyInputSchema = z.object({
  provider: z.literal("jira"),
  host: z.string().url(),
  email: z.string().email(),
  apiKey: z.string().min(1),
});

export const validateJiraCredentials = (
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

export const githubApiKeyInputSchema = z.object({
  provider: z.literal("github"),
  apiKey: z.string().min(1),
});

export interface GitHubUserInfo {
  login: string;
  userId: number;
  email: string | null;
}

export const fetchGitHubUserInfo = (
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

export const slackApiKeyInputSchema = z.object({
  provider: z.literal("slack"),
  botToken: z.string().min(1),
});

export interface SlackBotInfo {
  teamId: string;
  teamName: string;
  botUserId: string;
}

export const fetchSlackBotInfo = (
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

export const apiKeyInputSchema = z.discriminatedUnion("provider", [
  jiraApiKeyInputSchema,
  githubApiKeyInputSchema,
  slackApiKeyInputSchema,
]);

export interface SlackTeamInfo {
  readonly teamId: string;
  readonly teamName: string | null;
  readonly botUserId: string | null;
}

export interface EncryptedApiKeyData {
  apiKey: string;
  email: string | null;
  host: string | null;
  metadata: string | null;
  /** Present only for Slack — raw team info for updating the organization */
  slackTeamInfo?: SlackTeamInfo;
}

export const getEncryptedApiKeyData = async (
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

export const createGitHubClient = (token: string): Octokit =>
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

export const withGitHubErrorHandling = async <T>(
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

export const normalizeGitHubList = (
  entries: readonly string[]
): readonly string[] =>
  [...new Set(entries)].toSorted((a, b) => a.localeCompare(b));

export const safeDecryptToken = (token: string): string =>
  Result.fromThrowable(decrypt, () => undefined)(token).unwrapOr(token);
