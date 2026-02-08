import ts from "typescript";
import {
  collectFiles,
  createViolation,
  parseFile,
  type Violation,
  visitNodes,
} from "./utils";

const checkNode =
  (sourceFile: ts.SourceFile) =>
  (node: ts.Node): Violation[] => {
    if (ts.isTryStatement(node)) {
      return [createViolation(sourceFile, node, "try-catch (use neverthrow)")];
    }
    return [];
  };

export const findViolations = (filePath: string): Violation[] => {
  const sourceFile = parseFile(filePath);
  return visitNodes(sourceFile, checkNode(sourceFile));
};

export const run = (): Violation[] => collectFiles().flatMap(findViolations);

export const name = "no-try-catch";
export const description = "Disallows try-catch blocks (use neverthrow Result)";
