/**
 * GitHub Repository Operations
 * Handles repository metadata and tree operations
 */

import { githubTreeResponseSchema } from "@bot/github/schemas";
import type { AppError } from "@bot/utils/errors";
import { createGitHubError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { ResultAsync } from "neverthrow";
import { getDefaultBranch } from "./cache";

/**
 * Fetch a single page of organization repositories
 */
function fetchOrgReposPage(
  octokit: Octokit,
  org: string,
  page: number,
  perPage: number
): ResultAsync<Array<{ owner: string; repo: string }>, AppError> {
  return ResultAsync.fromPromise(
    octokit.repos.listForOrg({
      org,
      per_page: perPage,
      page,
      type: "all",
    }),
    (error) =>
      createGitHubError(`Failed to fetch repositories page ${page}`, error, {
        org,
        page,
      })
  ).map((response) =>
    response.data.map((repo) => ({
      owner: repo.owner.login,
      repo: repo.name,
    }))
  );
}

/**
 * Recursively fetch all pages of organization repositories
 */
function fetchAllOrgReposPages(
  octokit: Octokit,
  org: string,
  page: number,
  perPage: number,
  accumulated: Array<{ owner: string; repo: string }>
): ResultAsync<Array<{ owner: string; repo: string }>, AppError> {
  return fetchOrgReposPage(octokit, org, page, perPage).andThen((pageRepos) => {
    if (pageRepos.length === 0) {
      return ResultAsync.fromSafePromise(Promise.resolve(accumulated));
    }

    const newAccumulated = [...accumulated, ...pageRepos];

    if (pageRepos.length < perPage) {
      return ResultAsync.fromSafePromise(Promise.resolve(newAccumulated));
    }

    return fetchAllOrgReposPages(
      octokit,
      org,
      page + 1,
      perPage,
      newAccumulated
    );
  });
}

/**
 * Get all repositories for an organization
 */
export function getOrganizationRepositories(
  octokit: Octokit,
  org: string
): ResultAsync<Array<{ owner: string; repo: string }>, AppError> {
  return fetchAllOrgReposPages(octokit, org, 1, 100, []);
}

/**
 * Get the full file tree of a repository
 * Returns all file paths (not content, just paths)
 */
export function getRepositoryTree(
  octokit: Octokit,
  owner: string,
  repo: string,
  branch?: string
): ResultAsync<readonly string[], AppError> {
  // Get default branch if not specified
  const branchResult = branch
    ? ResultAsync.fromSafePromise(Promise.resolve(branch))
    : getDefaultBranch(octokit, owner, repo);

  return branchResult
    .andThen((targetBranch) =>
      // First get the branch to get its commit SHA
      ResultAsync.fromPromise(
        octokit.repos.getBranch({
          owner,
          repo,
          branch: targetBranch,
        }),
        (error) =>
          createGitHubError(
            `Failed to fetch branch ${targetBranch} for ${owner}/${repo}`,
            error,
            {
              owner,
              repo,
              branch: targetBranch,
            }
          )
      ).map((branchData) => ({
        targetBranch,
        treeSha: branchData.data.commit.commit.tree.sha,
      }))
    )
    .andThen(({ targetBranch, treeSha }) =>
      ResultAsync.fromPromise(
        octokit.git.getTree({
          owner,
          repo,
          tree_sha: treeSha,
          recursive: "true",
        }),
        (error) =>
          createGitHubError(
            `Failed to fetch tree for ${owner}/${repo}`,
            error,
            {
              owner,
              repo,
              branch: targetBranch,
              treeSha,
            }
          )
      ).andThen((response) => {
        // Validate the response
        const parseResult = githubTreeResponseSchema.safeParse(response.data);
        if (!parseResult.success) {
          const error = createGitHubError(
            "Invalid tree response from GitHub API",
            parseResult.error
          );
          return ResultAsync.fromPromise(Promise.reject(error), () => error);
        }

        // Filter to only actual files (not directories)
        const filePaths = parseResult.data.tree
          .filter((item) => item.type === "blob" && item.path)
          .map((item) => item.path)
          .filter((path): path is string => path !== undefined);

        return ResultAsync.fromSafePromise(Promise.resolve(filePaths));
      })
    );
}
