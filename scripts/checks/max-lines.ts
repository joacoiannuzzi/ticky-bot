import fs from "node:fs";
import { collectFiles, type Violation } from "./utils";

const MAX_LINES = 600;

/** Directories excluded from the check (e.g. generated UI components, migrations). */
const EXCLUDED_DIRS = [
  "apps/web/src/components/ui",
  "packages/db/src/migrations",
  "server.ts",
];

const isExcluded = (filePath: string): boolean =>
  EXCLUDED_DIRS.some((dir) => filePath.includes(dir));

export const findViolations = (filePath: string): Violation[] => {
  if (isExcluded(filePath)) {
    return [];
  }

  const content = fs.readFileSync(filePath, "utf8");
  const lineCount = content.split("\n").length;

  if (lineCount > MAX_LINES) {
    return [
      {
        filePath,
        line: lineCount,
        column: 1,
        snippet: `${lineCount} lines (max ${MAX_LINES})`,
        reason: `File exceeds ${MAX_LINES} line limit — consider splitting into smaller modules`,
      },
    ];
  }

  return [];
};

export const run = (): Violation[] => collectFiles().flatMap(findViolations);

export const name = "max-lines";
export const description = `Enforces a ${MAX_LINES}-line limit per file to encourage modular code`;
