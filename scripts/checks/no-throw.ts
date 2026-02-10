import ts from "typescript";
import {
  collectFiles,
  createViolation,
  parseFile,
  type Violation,
  visitNodes,
} from "./utils";

/** Directories excluded from the check (e.g. generated UI components). */
const EXCLUDED_DIRS = ["apps/web/src/components/ui"];

const isExcluded = (filePath: string): boolean =>
  EXCLUDED_DIRS.some((dir) => filePath.includes(dir));

/**
 * Check whether a throw statement uses `throw new Error(...)`.
 *
 * Only `throw new Error(...)` (the base Error class) is flagged.
 * Framework-required patterns are allowed:
 *   - `throw new ORPCError(...)` — oRPC
 *   - `throw redirect(...)` — TanStack Router
 *   - `throw new AgentCancelledError(...)` — AI SDK signal
 *   - `throw result.error` — re-throwing a typed error
 */
const isViolation = (node: ts.ThrowStatement): boolean => {
  const expr = node.expression;
  if (!expr) {
    return false;
  }

  // Flag: throw new Error(...)
  if (ts.isNewExpression(expr) && ts.isIdentifier(expr.expression)) {
    return expr.expression.text === "Error";
  }

  return false;
};

const checkNode =
  (sourceFile: ts.SourceFile) =>
  (node: ts.Node): Violation[] => {
    if (ts.isThrowStatement(node) && isViolation(node)) {
      return [
        createViolation(
          sourceFile,
          node,
          "throw new Error() (use neverthrow Result or a typed error class)"
        ),
      ];
    }
    return [];
  };

export const findViolations = (filePath: string): Violation[] => {
  if (isExcluded(filePath)) {
    return [];
  }
  const sourceFile = parseFile(filePath);
  return visitNodes(sourceFile, checkNode(sourceFile));
};

export const run = (): Violation[] => collectFiles().flatMap(findViolations);

export const name = "no-throw";
export const description =
  "Disallows throw new Error() (use neverthrow Result or a typed error class)";
