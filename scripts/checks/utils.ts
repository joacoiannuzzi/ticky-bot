import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT_DIR = process.cwd();
const EXCLUDED_DIRS = new Set([
  ".git",
  ".next",
  ".output",
  ".turbo",
  ".vercel",
  "coverage",
  "dist",
  "node_modules",
  "scripts",
]);
const EXCLUDED_SUFFIXES = [".gen.ts", ".gen.tsx"];
const INCLUDED_EXTENSIONS = new Set([".ts", ".tsx"]);

export interface Violation {
  filePath: string;
  line: number;
  column: number;
  snippet: string;
  reason: string;
}

const shouldIgnoreFile = (filePath: string): boolean =>
  EXCLUDED_SUFFIXES.some((suffix) => filePath.endsWith(suffix));

export const collectFiles = (dir: string = ROOT_DIR): string[] => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        return [];
      }
      return collectFiles(fullPath);
    }

    if (!entry.isFile()) {
      return [];
    }

    const extension = path.extname(entry.name);
    if (!INCLUDED_EXTENSIONS.has(extension)) {
      return [];
    }

    if (shouldIgnoreFile(fullPath)) {
      return [];
    }

    return [fullPath];
  });
};

export const parseFile = (filePath: string): ts.SourceFile => {
  const sourceText = fs.readFileSync(filePath, "utf8");
  const scriptKind = filePath.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  return ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind
  );
};

export const createViolation = (
  sourceFile: ts.SourceFile,
  node: ts.Node,
  reason: string
): Violation => {
  const start = node.getStart(sourceFile);
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(start);
  const snippet = sourceFile
    .getFullText()
    .slice(start, node.getEnd())
    .split("\n")[0]
    ?.trim();
  return {
    filePath: sourceFile.fileName,
    line: line + 1,
    column: character + 1,
    snippet: snippet ?? "",
    reason,
  };
};

export const visitNodes = (
  sourceFile: ts.SourceFile,
  visitor: (node: ts.Node) => Violation[]
): Violation[] => {
  const visit = (node: ts.Node): Violation[] => {
    const currentViolations = visitor(node);
    const childViolations = node
      .getChildren(sourceFile)
      .flatMap((child) => visit(child));
    return currentViolations.concat(childViolations);
  };
  return visit(sourceFile);
};
