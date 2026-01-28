import fs from "node:fs";
import path from "node:path";
import { createEnv } from "@t3-oss/env-core";
import dotenv from "dotenv";
import { z } from "zod";

// Find the monorepo root by looking for package.json with workspaces field
function findMonorepoRoot(startDir: string): string {
  let currentDir = startDir;

  while (currentDir !== path.dirname(currentDir)) {
    const packageJsonPath = path.join(currentDir, "package.json");

    if (fs.existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(
          fs.readFileSync(packageJsonPath, "utf8")
        );
        if (packageJson.workspaces) {
          return currentDir;
        }
      } catch {
        // Continue searching if we can't parse the file
      }
    }

    currentDir = path.dirname(currentDir);
  }

  // Fallback to cwd if we can't find the root
  return process.cwd();
}

// Load .env from the monorepo root
const monorepoRoot = findMonorepoRoot(process.cwd());
dotenv.config({ path: path.join(monorepoRoot, ".env") });

const githubRepoSchema = z
  .string()
  .regex(/^[^/]+\/[^/]+$/, "Must be in format: owner/repo")
  .transform((value) => {
    const [owner, repo] = value.split("/");
    if (!(owner && repo)) {
      throw new Error(`Invalid repo format: ${value}`);
    }
    return { owner: owner.trim(), repo: repo.trim() };
  });

const githubReposSchema = z
  .string()
  .optional()
  .transform((value) => {
    if (!value) {
      return undefined;
    }
    const repos = value
      .split(",")
      .map((repo) => repo.trim())
      .filter((repo) => repo.length > 0);
    return repos.length > 0 ? repos : undefined;
  })
  .pipe(z.array(githubRepoSchema).optional());

const githubOrgsSchema = z
  .string()
  .optional()
  .transform((value) => {
    if (!value) {
      return undefined;
    }
    const orgs = value
      .split(",")
      .map((org) => org.trim())
      .filter((org) => org.length > 0);
    return orgs.length > 0 ? orgs : undefined;
  });

// Resolve relative SQLite paths to the monorepo root
const databaseUrlSchema = z
  .string()
  .min(1)
  .transform((url) => {
    if (url.startsWith("file:")) {
      const dbPath = url.slice(5);
      if (!path.isAbsolute(dbPath)) {
        return `file:${path.join(monorepoRoot, dbPath)}`;
      }
    }
    return url;
  });

const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "production"]).default("development"),
    DATABASE_URL: databaseUrlSchema,

    BETTER_AUTH_SECRET: z.string().min(32),
    APP_BASE_URL: z.url(),

    SLACK_BOT_TOKEN: z.string().min(1).optional(),
    SLACK_APP_TOKEN: z.string().min(1),
    SLACK_SIGNING_SECRET: z.string().min(1),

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
    GITHUB_REPOS: githubReposSchema,
    GITHUB_ORGS: githubOrgsSchema,

    JIRA_HOST: z.url().optional(),
    JIRA_EMAIL: z.string().trim().email().optional(),
    JIRA_API_TOKEN: z.string().trim().min(1).optional(),

    OPENROUTER_API_KEY: z.string().min(1),
    AI_MODEL: z.string().optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});

const jiraValues = [env.JIRA_HOST, env.JIRA_EMAIL, env.JIRA_API_TOKEN].filter(
  Boolean
).length;

if (jiraValues > 0 && jiraValues < 3) {
  throw new Error(
    "JIRA_HOST, JIRA_EMAIL, and JIRA_API_TOKEN are required when using Jira API tokens."
  );
}

export { env };
