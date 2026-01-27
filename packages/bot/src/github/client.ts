/**
 * GitHub API Client
 * Creates GitHub client instances
 */

import { Octokit } from "@octokit/rest";

/**
 * Create a GitHub client instance
 */
export function createGitHubClient(token?: string): Octokit {
  return new Octokit({
    auth: token,
  });
}
