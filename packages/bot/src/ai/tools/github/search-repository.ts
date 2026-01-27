/**
 * Search Repository Tool
 * Searches for code patterns in a repository
 */

import { semanticSearch } from "@bot/github/search";
import type { Octokit } from "@octokit/rest";
import { asSchema, tool } from "ai";
import { z } from "zod";

const searchSchema = z.object({
  owner: z.string().describe("Repository owner (e.g., 'Jibber-Jabber-Inc')"),
  repo: z.string().describe("Repository name (e.g., 'jib-jab-client')"),
  query: z
    .string()
    .describe("Search query (e.g., 'chat', 'websocket', 'authentication')"),
  maxResults: z
    .number()
    .default(10)
    .describe("Maximum number of results to return (default: 10)"),
});

export function createSearchRepositoryTool(
  octokit: Octokit,
  availableRepos: Array<{ owner: string; repo: string }>
) {
  return tool({
    description:
      "Search for specific files or code patterns in a repository. Use this when you know what you're looking for (e.g., 'chat', 'websocket', 'authentication').",
    inputSchema: asSchema(searchSchema),
    execute: async ({
      owner,
      repo,
      query,
      maxResults,
    }: z.infer<typeof searchSchema>) => {
      console.log(
        `\n🔧 [searchRepository] INPUT: owner="${owner}", repo="${repo}", query="${query}", maxResults=${maxResults}`
      );

      // Verify repo is in available list
      const isAvailable = availableRepos.some(
        (r) => r.owner === owner && r.repo === repo
      );
      if (!isAvailable) {
        const error = `Repository ${owner}/${repo} is not available`;
        console.log(`   ❌ ERROR: ${error}`);
        return {
          success: false,
          error,
        };
      }

      console.log("   🔍 Searching GitHub...");
      const resultsResult = await semanticSearch(octokit, query, {
        owner,
        repo,
        maxResults,
      });

      if (resultsResult.isErr()) {
        const errorMsg = resultsResult.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
        };
      }

      const results = resultsResult.value;
      console.log(`   📊 Search results: ${results.length} files found`);
      if (results.length > 0) {
        console.log(
          `   📄 Results: ${results
            .slice(0, 5)
            .map((r) => r.path)
            .join(", ")}`
        );
      }

      const limitedResults = results.slice(0, maxResults);

      const result = {
        success: true,
        repository: `${owner}/${repo}`,
        query,
        resultsFound: results.length,
        results: limitedResults.map((r) => ({
          path: r.path,
          url: r.url,
        })),
      };

      console.log(`   ✅ OUTPUT: Returning ${result.results.length} results`);
      return result;
    },
  });
}
