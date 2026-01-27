/**
 * GitHub Cache Management
 * Handles caching for GitHub API responses
 */

import { createGitHubError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { ResultAsync } from "neverthrow";

/**
 * Get the default branch for a repository
 */
export function getDefaultBranch(
  octokit: Octokit,
  owner: string,
  repo: string
): ResultAsync<string, never> {
  return ResultAsync.fromPromise(octokit.repos.get({ owner, repo }), (error) =>
    createGitHubError(
      `Failed to get default branch for ${owner}/${repo}`,
      error
    )
  )
    .map((response) => response.data.default_branch || "main")
    .orElse(() => {
      console.log(
        `   ⚠️  Failed to get default branch for ${owner}/${repo}, using 'main'`
      );
      return ResultAsync.fromSafePromise(Promise.resolve("main"));
    });
}
