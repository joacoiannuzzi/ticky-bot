/**
 * GitHub File Operations
 * Handles file reading and content retrieval
 */

import type { SearchResult } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createGitHubError, getErrorMessage } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { ResultAsync } from "neverthrow";
import { z } from "zod";
import { getDefaultBranch } from "./cache";

// Zod schema for GitHub file content response
const githubFileContentSchema = z.object({
  content: z.string(),
  path: z.string(),
  size: z.number(),
  html_url: z.string().optional(),
  sha: z.string().optional(),
});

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
        (error) => createGitHubError(`Failed to fetch ${path}`, error)
      )
        .map((response) => {
          if (Array.isArray(response.data)) {
            return null;
          }

          const parsed = githubFileContentSchema.safeParse(response.data);
          if (!parsed.success) {
            return null;
          }

          const {
            content: base64Content,
            path: filePath,
            size,
            html_url,
            sha,
          } = parsed.data;
          const content = Buffer.from(base64Content, "base64").toString(
            "utf-8"
          );
          const result: SearchResult = {
            path: filePath,
            content,
            size,
            url: html_url ?? "",
            ...(sha && { sha }),
          };
          return result;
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
