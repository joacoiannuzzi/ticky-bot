/**
 * GitHub Exploration Tools for AI
 * Provides autonomous repository exploration capabilities
 */

import type { Octokit } from "@octokit/rest";
import { createListRepositoryFilesTool } from "./github/list-repository-files";
import { createReadFilesTool } from "./github/read-files";
import { createSearchRepositoryTool } from "./github/search-repository";

/**
 * Create GitHub exploration tools for the AI
 */
export function createGitHubTools(
  octokit: Octokit,
  availableRepos: Array<{ owner: string; repo: string }>,
  options?: {
    onFilesRead?: (count: number) => void;
  }
) {
  return {
    listRepositoryFiles: createListRepositoryFilesTool(octokit, availableRepos),
    searchRepository: createSearchRepositoryTool(octokit, availableRepos),
    readFiles: createReadFilesTool(octokit, availableRepos, options),
  };
}
