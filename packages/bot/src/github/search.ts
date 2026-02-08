/**
 * GitHub Search Operations
 * Handles code search functionality
 */

import type { SearchResult } from "@bot/types";
import type { AppError } from "@bot/utils/errors";
import { createGitHubError } from "@bot/utils/errors";
import type { Octokit } from "@octokit/rest";
import { ResultAsync } from "neverthrow";
import { z } from "zod";

// Zod schema for GitHub file content in search results
const githubFileContentSchema = z.object({
  content: z.string(),
  size: z.number(),
});

/**
 * Build repository query part
 */
function buildRepoQuery(
  repo: string | undefined,
  owner: string | undefined
): string[] {
  if (repo && owner) {
    return [`repo:${owner}/${repo}`];
  }
  if (owner) {
    return [`user:${owner}`];
  }
  return [];
}

/**
 * Semantic search using GitHub's code search API
 */
export function semanticSearch(
  octokit: Octokit,
  query: string,
  options: {
    repo?: string;
    owner?: string;
    language?: string[];
    maxResults?: number;
    branch?: string;
  } = {}
): ResultAsync<readonly SearchResult[], AppError> {
  const { repo, owner, language, maxResults = 20, branch } = options;

  const repoQuery = buildRepoQuery(repo, owner);
  const languageQuery =
    language && language.length > 0
      ? [`language:${language.join(" language:")}`]
      : [];
  const branchQuery = branch ? [`ref:${branch}`] : [];

  const searchQuery = [
    query,
    ...repoQuery,
    ...languageQuery,
    ...branchQuery,
  ].join(" ");

  return ResultAsync.fromPromise(
    octokit.search.code({
      q: searchQuery,
      per_page: Math.min(maxResults, 100),
    }),
    (error) => createGitHubError(`GitHub search failed: ${searchQuery}`, error)
  ).andThen((response) => {
    console.log(
      `   GitHub API returned ${response.data.total_count} results for: "${searchQuery}"`
    );

    const filePromises = response.data.items.slice(0, maxResults).map((item) =>
      ResultAsync.fromPromise(
        octokit.repos.getContent({
          owner: item.repository.owner.login,
          repo: item.repository.name,
          path: item.path,
          ...(branch !== undefined && { ref: branch }),
        }),
        (error) =>
          createGitHubError(`Failed to fetch file content: ${item.path}`, error)
      )
        .map((fileContent) => {
          if (Array.isArray(fileContent.data)) {
            return null;
          }

          const parsed = githubFileContentSchema.safeParse(fileContent.data);
          if (!parsed.success) {
            return null;
          }

          const content = Buffer.from(parsed.data.content, "base64").toString(
            "utf-8"
          );
          const result: SearchResult = {
            path: item.path,
            content,
            size: parsed.data.size,
            url: typeof item.html_url === "string" ? item.html_url : "",
            ...(typeof item.sha === "string" && { sha: item.sha }),
          };
          return result;
        })
        .orElse((error) => {
          console.error(`Error fetching ${item.path}:`, error);
          return ResultAsync.fromSafePromise(Promise.resolve(null));
        })
    );

    return ResultAsync.combine(filePromises).map((results) =>
      results.filter((file): file is SearchResult => file !== null)
    );
  });
}
