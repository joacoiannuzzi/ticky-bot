/**
 * Read Files Tool
 * Reads specific files from a repository
 */

import { getFilesByPaths } from "@bot/github/files";
import type { Octokit } from "@octokit/rest";
import { asSchema, tool } from "ai";
import { z } from "zod";

/** Max characters returned per file in full mode */
const FULL_MODE_CHAR_LIMIT = 1500;

/** Max characters returned per file in summary mode */
const SUMMARY_MODE_CHAR_LIMIT = 800;

/**
 * Patterns that identify structural lines worth keeping in a summary.
 * Matches: export, import, function, class, interface, type, const/let with arrow fns, etc.
 */
const SIGNATURE_PATTERNS = [
  /^\s*export\s/,
  /^\s*import\s/,
  /^\s*(export\s+)?(default\s+)?(async\s+)?function\s/,
  /^\s*(export\s+)?(default\s+)?class\s/,
  /^\s*(export\s+)?interface\s/,
  /^\s*(export\s+)?type\s/,
  /^\s*(export\s+)?enum\s/,
  /^\s*(export\s+)?(const|readonly)\s+\w+\s*[=:]/,
] as const;

/**
 * Extract only structural information from file content:
 * exports, function/class/interface/type signatures, and imports.
 */
function summarizeFileContent(content: string): string {
  const lines = content.split("\n");
  const signatureLines = lines.filter((line) => {
    const trimmed = line.trimStart();
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*")) {
      return false;
    }
    return SIGNATURE_PATTERNS.some((pattern) => pattern.test(line));
  });

  return signatureLines.join("\n").slice(0, SUMMARY_MODE_CHAR_LIMIT);
}

const readFilesSchema = z.object({
  owner: z.string().describe("Repository owner (e.g., 'Jibber-Jabber-Inc')"),
  repo: z.string().describe("Repository name (e.g., 'jib-jab-client')"),
  paths: z
    .array(z.string())
    .max(3)
    .describe(
      "Array of file paths to read (max 3). Example: ['src/index.ts', 'src/utils/helper.ts']"
    ),
  mode: z
    .enum(["full", "summary"])
    .default("full")
    .describe(
      "Mode: 'full' returns file content (truncated to 1500 chars). 'summary' returns only exports, function/class signatures, and type definitions — much cheaper on tokens. Use 'summary' first to understand file structure, then 'full' only for files you need detailed content from."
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
      "Read the contents of specific files from a repository. Use this after finding relevant files with listRepositoryFiles or searchRepository. Maximum 3 files per call. Supports 'summary' mode to get only function signatures and exports (saves tokens) — use it first, then read 'full' only when needed.",
    inputSchema: asSchema(readFilesSchema),
    execute: async ({
      owner,
      repo,
      paths,
      mode,
    }: z.infer<typeof readFilesSchema>) => {
      console.log(
        `\n🔧 [readFiles] INPUT: owner="${owner}", repo="${repo}", mode="${mode}", paths=[${paths.join(", ")}]`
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

      console.log(`   📖 Reading ${paths.length} file(s) in ${mode} mode...`);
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

      const isSummary = mode === "summary";
      const charLimit = isSummary
        ? SUMMARY_MODE_CHAR_LIMIT
        : FULL_MODE_CHAR_LIMIT;

      const result = {
        success: true,
        repository: `${owner}/${repo}`,
        mode,
        filesRead: files.length,
        files: files.map((f) => {
          const processedContent = isSummary
            ? summarizeFileContent(f.content)
            : f.content.slice(0, FULL_MODE_CHAR_LIMIT);

          return {
            path: f.path,
            content: processedContent,
            size: f.content.length,
            truncated: f.content.length > charLimit,
            url: f.url,
          };
        }),
      };

      console.log(
        `   ✅ OUTPUT: Returning ${result.filesRead} files in ${mode} mode (limit: ${charLimit} chars each)`
      );
      return result;
    },
  });
}
