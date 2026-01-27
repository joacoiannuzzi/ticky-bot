/**
 * List Repository Files Tool
 * Lists all files in a GitHub repository
 */

import { getRepositoryTree } from "@bot/github/repository";
import type { Octokit } from "@octokit/rest";
import { asSchema, tool } from "ai";
import { z } from "zod";

const listFilesSchema = z.object({
  owner: z.string().describe("Repository owner (e.g., 'Jibber-Jabber-Inc')"),
  repo: z.string().describe("Repository name (e.g., 'jib-jab-client')"),
});

function isCodeFile(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    (lower.endsWith(".ts") ||
      lower.endsWith(".tsx") ||
      lower.endsWith(".js") ||
      lower.endsWith(".jsx") ||
      lower.endsWith(".py") ||
      lower.endsWith(".java") ||
      lower.endsWith(".kt") ||
      lower.endsWith(".go")) &&
    !lower.includes("node_modules/") &&
    !lower.includes("dist/") &&
    !lower.includes("build/")
  );
}

export function createListRepositoryFilesTool(
  octokit: Octokit,
  availableRepos: Array<{ owner: string; repo: string }>
) {
  return tool({
    description:
      "List all files in a GitHub repository to understand its structure. Use this to explore what files are available before reading specific ones.",
    inputSchema: asSchema(listFilesSchema),
    execute: async ({ owner, repo }: z.infer<typeof listFilesSchema>) => {
      console.log(
        `\n🔧 [listRepositoryFiles] INPUT: owner="${owner}", repo="${repo}"`
      );

      // Verify repo is in available list
      const isAvailable = availableRepos.some(
        (r) => r.owner === owner && r.repo === repo
      );
      if (!isAvailable) {
        const error = `Repository ${owner}/${repo} is not available. Available repos: ${availableRepos.map((r) => `${r.owner}/${r.repo}`).join(", ")}`;
        console.log(`   ❌ ERROR: ${error}`);
        return {
          success: false,
          error,
        };
      }

      console.log("   📂 Fetching repository tree...");
      const treeResult = await getRepositoryTree(octokit, owner, repo);

      if (treeResult.isErr()) {
        const errorMsg = treeResult.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
        };
      }

      const tree = treeResult.value;
      console.log(`   📊 Total files in tree: ${tree.length}`);

      // Filter to code files only
      const codeFiles = tree.filter(isCodeFile);

      console.log(`   ✅ Code files found: ${codeFiles.length}`);
      console.log(`   📄 Sample files: ${codeFiles.slice(0, 5).join(", ")}`);

      const result = {
        success: true,
        repository: `${owner}/${repo}`,
        totalFiles: tree.length,
        codeFiles: codeFiles.length,
        files: codeFiles.slice(0, 100), // Limit to first 100 for context
        note:
          codeFiles.length > 100
            ? `Showing first 100 of ${codeFiles.length} code files. Use searchRepository for specific files.`
            : undefined,
      };

      console.log(`   ✅ OUTPUT: Returning ${result.files.length} files`);
      return result;
    },
  });
}
