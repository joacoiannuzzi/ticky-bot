/**
 * Read Files Tool
 * Reads specific files from a repository
 */

import { getFilesByPaths } from "@bot/github/files";
import type { Octokit } from "@octokit/rest";
import { asSchema, tool } from "ai";
import { z } from "zod";

const readFilesSchema = z.object({
  owner: z.string().describe("Repository owner (e.g., 'Jibber-Jabber-Inc')"),
  repo: z.string().describe("Repository name (e.g., 'jib-jab-client')"),
  paths: z
    .array(z.string())
    .max(5)
    .describe(
      "Array of file paths to read (max 5). Example: ['src/index.ts', 'src/utils/helper.ts']"
    ),
});

export function createReadFilesTool(
  octokit: Octokit,
  availableRepos: Array<{ owner: string; repo: string }>,
  options?: {
    onFilesRead?: (count: number) => void;
  }
) {
  return tool({
    description:
      "Read the contents of specific files from a repository. Use this after finding relevant files with listRepositoryFiles or searchRepository. Maximum 5 files per call.",
    inputSchema: asSchema(readFilesSchema),
    execute: async ({
      owner,
      repo,
      paths,
    }: z.infer<typeof readFilesSchema>) => {
      console.log(
        `\n🔧 [readFiles] INPUT: owner="${owner}", repo="${repo}", paths=[${paths.join(", ")}]`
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

      console.log(`   📖 Reading ${paths.length} file(s)...`);
      const filesResult = await getFilesByPaths(octokit, owner, repo, paths);

      if (filesResult.isErr()) {
        const errorMsg = filesResult.error.message;
        console.log(`   ❌ ERROR: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
        };
      }

      const files = filesResult.value;
      console.log(`   ✅ Successfully read ${files.length} file(s)`);
      options?.onFilesRead?.(files.length);

      const fileLogs = files.map(
        (file) => `   📄 ${file.path}: ${file.content.length} bytes`
      );
      if (fileLogs.length > 0) {
        console.log(fileLogs.join("\n"));
      }

      const result = {
        success: true,
        repository: `${owner}/${repo}`,
        filesRead: files.length,
        files: files.map((f) => ({
          path: f.path,
          content: f.content.slice(0, 3000), // Limit content to 3000 chars per file
          size: f.content.length,
          truncated: f.content.length > 3000,
          url: f.url, // Include GitHub URL for reference
        })),
      };

      console.log(
        `   ✅ OUTPUT: Returning ${result.filesRead} files (content truncated to 3000 chars each)`
      );
      return result;
    },
  });
}
