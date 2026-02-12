import fs from "node:fs";
import path from "node:path";
import { createEnv } from "@t3-oss/env-core";
import dotenv from "dotenv";
import { err, ok, Result } from "neverthrow";
import { z } from "zod";

// Inside Docker the image only contains the bundled output (no monorepo, no
// .env file). Environment variables are already injected by Docker at runtime.
const isDocker = fs.existsSync("/.dockerenv");

const packageJsonSchema = z.object({ workspaces: z.unknown().optional() });

const safeParsePackageJson = (
  filePath: string
): Result<{ workspaces?: unknown }, Error> =>
  Result.fromThrowable(
    () => fs.readFileSync(filePath, "utf8"),
    (error) => (error instanceof Error ? error : new Error("Read failed"))
  )()
    .map((content) => JSON.parse(content))
    .andThen((parsed) => {
      const result = packageJsonSchema.safeParse(parsed);
      if (!result.success) {
        return err(new Error("Invalid package.json structure"));
      }
      return ok(result.data);
    });

// Find the monorepo root by looking for package.json with workspaces field
function findMonorepoRoot(startDir: string): string {
  const packageJsonPath = path.join(startDir, "package.json");

  if (fs.existsSync(packageJsonPath)) {
    const parseResult = safeParsePackageJson(packageJsonPath);
    if (parseResult.isOk() && parseResult.value.workspaces) {
      return startDir;
    }
    // Continue searching if we can't parse the file or no workspaces
  }

  const parentDir = path.dirname(startDir);
  if (startDir === parentDir) {
    return process.cwd();
  }

  return findMonorepoRoot(parentDir);
}

// In Docker, use cwd directly; otherwise locate the monorepo root and load .env
const baseDir = isDocker ? process.cwd() : findMonorepoRoot(process.cwd());

if (!isDocker) {
  dotenv.config({ path: path.join(baseDir, ".env") });
}

// Resolve relative SQLite paths to the base directory
const databaseUrlSchema = z
  .string()
  .min(1)
  .default("local.db")
  .transform((url) => {
    if (url.startsWith("file:")) {
      const dbPath = url.slice(5);
      if (!path.isAbsolute(dbPath)) {
        return `file:${path.join(baseDir, dbPath)}`;
      }
    }
    // Bare filename without file: prefix — treat as relative SQLite path
    if (!(url.includes("://") || url.startsWith("file:"))) {
      return `file:${path.join(baseDir, url)}`;
    }
    return url;
  });

const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "production"]).default("development"),
    APP_MODE: z.enum(["standalone", "multiple"]).default("standalone"),
    DATABASE_URL: databaseUrlSchema,

    BETTER_AUTH_SECRET: z.string().min(32),
    APP_BASE_URL: z.url(),

    SLACK_APP_TOKEN: z.string().min(1).optional(),
    SLACK_BOT_TOKEN: z.string().min(1).optional(),
    SLACK_SIGNING_SECRET: z.string().min(1).optional(),

    GITHUB_CLIENT_ID: z.string().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
    GITHUB_OAUTH_SCOPES: z
      .string()
      .default("read:org repo read:user user:email"),

    SLACK_CLIENT_ID: z.string().min(1).optional(),
    SLACK_CLIENT_SECRET: z.string().min(1).optional(),

    ATLASSIAN_CLIENT_ID: z.string().min(1).optional(),
    ATLASSIAN_CLIENT_SECRET: z.string().min(1).optional(),
    ATLASSIAN_OAUTH_SCOPES: z
      .string()
      .default("read:jira-user read:jira-work write:jira-work offline_access"),

    GITHUB_TOKEN: z.string().trim().min(1).optional(),
    GITHUB_ORGS: z.string().optional(),
    GITHUB_REPOS: z.string().optional(),

    JIRA_HOST: z.url().optional(),
    JIRA_EMAIL: z.string().trim().email().optional(),
    JIRA_API_TOKEN: z.string().trim().min(1).optional(),

    RESEND_API_KEY: z.string().min(1).optional(),
    RESEND_FROM_EMAIL: z.string().optional(),

    AI_PROVIDER: z.enum(["openrouter", "openai"]).default("openrouter"),
    AI_API_KEY: z.string().min(1).optional(),
    AI_MODEL: z.string().optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});

const jiraValues = [env.JIRA_HOST, env.JIRA_EMAIL, env.JIRA_API_TOKEN].filter(
  Boolean
).length;

if (jiraValues > 0 && jiraValues < 3) {
  console.error(
    "JIRA_HOST, JIRA_EMAIL, and JIRA_API_TOKEN are required when using Jira API tokens."
  );
  process.exit(1);
}

export { env };
