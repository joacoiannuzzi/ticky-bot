import { getOrganizationRepositories } from "@bot/github/repository";
import type { AppError } from "@bot/utils/errors";
import { createConfigError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { BotContext } from "../state";
import {
  dedupeRepos,
  isRepoEntry,
  parseRepoString,
} from "./ticket-creation-repos";

interface RepoEntry {
  owner: string;
  repo: string;
}

const resolveRepoSettings = async (
  bot: BotContext,
  teamId: string
): Promise<{
  allowedOrgs: readonly string[];
  allowedRepos: readonly string[];
}> => {
  // 1. Try DB first
  const dbSettings = await bot.db.getOrgSettings(teamId);
  const dbOrgs = dbSettings?.allowedOrgs ?? [];
  const dbRepos = dbSettings?.allowedRepos ?? [];

  if (dbOrgs.length > 0 || dbRepos.length > 0) {
    return { allowedOrgs: dbOrgs, allowedRepos: dbRepos };
  }

  // 2. Fall back to env vars
  const envOrgs = bot.config.github.allowedOrgs ?? [];
  const envRepos = bot.config.github.allowedRepos ?? [];

  return { allowedOrgs: envOrgs, allowedRepos: envRepos };
};

const fetchOrgRepos = async (
  githubClient: Octokit,
  allowedOrgs: readonly string[]
): Promise<{ repos: readonly RepoEntry[]; errors: readonly string[] }> => {
  const results = await Promise.all(
    allowedOrgs.map(async (org) => {
      const result = await getOrganizationRepositories(githubClient, org);
      if (result.isErr()) {
        console.error(`   ⚠️  Failed to fetch repos for ${org}:`, result.error);
        const emptyRepos: RepoEntry[] = [];
        return { repos: emptyRepos, error: org };
      }
      return { repos: result.value, error: null };
    })
  );

  const repos = results.flatMap((r) => r.repos);
  const errors = results
    .map((r) => r.error)
    .filter((error): error is string => error !== null);

  return { repos, errors };
};

export const loadRepositoriesForRequest = (params: {
  bot: BotContext;
  teamId: string;
  githubClient: Octokit;
  updateStatus: (text: string) => Promise<void>;
}): ResultAsync<RepoEntry[], AppError> =>
  okAsync(undefined)
    .andThen(() =>
      ResultAsync.fromSafePromise(
        resolveRepoSettings(params.bot, params.teamId)
      )
    )
    .andThen(({ allowedOrgs, allowedRepos }) => {
      if (allowedOrgs.length === 0 && allowedRepos.length === 0) {
        return errAsync(
          createConfigError(
            "No GitHub repositories configured. Set GITHUB_ORGS or GITHUB_REPOS environment variables, or configure allowed repositories in organization settings."
          )
        );
      }

      return ResultAsync.fromSafePromise(
        params.updateStatus(
          ":hourglass_flowing_sand: Loading GitHub repositories..."
        )
      ).andThen(() => {
        console.log(
          `🔧 Fetching repositories for ${allowedOrgs.length} allowed GitHub orgs...`
        );

        return ResultAsync.fromSafePromise(
          fetchOrgRepos(params.githubClient, allowedOrgs)
        ).andThen(({ repos: reposFromOrgs, errors: failedOrgs }) => {
          const reposFromSettings = allowedRepos
            .map(parseRepoString)
            .filter(isRepoEntry);

          const allRepos = dedupeRepos([
            ...reposFromSettings,
            ...reposFromOrgs,
          ]);

          // If we had orgs configured but ALL fetches failed and no explicit repos either
          if (
            allRepos.length === 0 &&
            failedOrgs.length > 0 &&
            reposFromSettings.length === 0
          ) {
            return errAsync(
              createConfigError(
                `Failed to fetch repositories from all configured GitHub orgs: ${failedOrgs.join(", ")}. Check your GITHUB_TOKEN permissions.`
              )
            );
          }

          if (allRepos.length === 0) {
            return errAsync(
              createConfigError(
                "No GitHub repositories found. The configured orgs returned no repositories. Verify your GITHUB_ORGS, GITHUB_REPOS, and GITHUB_TOKEN configuration."
              )
            );
          }

          console.log(`   ✅ Loaded ${allRepos.length} repositories`);
          return okAsync(allRepos);
        });
      });
    });
