/**
 * GitHub File Operations
 * Handles file reading and content retrieval
 */

import type { SearchResult } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createGitHubError, getErrorMessage } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { ResultAsync } from "neverthrow";
import { getDefaultBranch } from "./cache";

/**
 * Fetch specific files by their paths
 */
export function getFilesByPaths(
  octokit: Octokit,
  owner: string,
  repo: string,
  paths: string[],
  branch?: string
): ResultAsync<readonly SearchResult[], AppError> {
  // Get default branch if not specified
  const branchResult = branch
    ? ResultAsync.fromSafePromise(Promise.resolve(branch))
    : getDefaultBranch(octokit, owner, repo);

  return branchResult.andThen((targetBranch) => {
    const filePromises = paths.map((path) =>
      ResultAsync.fromPromise(
        octokit.repos.getContent({
          owner,
          repo,
          path,
          ref: targetBranch,
        }),
        (error) => createGitHubError(`Failed to fetch ${path}`, error, { path })
      )
        .map((response) => {
          const { data } = response;
          if (
            !Array.isArray(data) &&
            "content" in data &&
            data.content &&
            typeof data.path === "string" &&
            typeof data.size === "number"
          ) {
            const content = Buffer.from(data.content, "base64").toString(
              "utf-8"
            );
            const result: SearchResult = {
              path: data.path,
              content,
              size: data.size,
              url: typeof data.html_url === "string" ? data.html_url : "",
              ...(typeof data.sha === "string" && { sha: data.sha }),
            };
            return result;
          }
          return null;
        })
        .orElse((error) => {
          console.log(
            `   ⚠️  Failed to fetch ${path}: ${getErrorMessage(error)}`
          );
          return ResultAsync.fromSafePromise(Promise.resolve(null));
        })
    );

    return ResultAsync.combine(filePromises).map((results) =>
      results.filter((file): file is SearchResult => file !== null)
    );
  });
}
