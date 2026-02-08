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
    if (ts.isSwitchStatement(node)) {
      return [
        createViolation(sourceFile, node, "switch statement (use ts-pattern)"),
      ];
    }
    return [];
  };

export const findViolations = (filePath: string): Violation[] => {
  const sourceFile = parseFile(filePath);
  return visitNodes(sourceFile, checkNode(sourceFile));
};

export const run = (): Violation[] => collectFiles().flatMap(findViolations);

export const name = "no-switch";
export const description = "Disallows switch statements (use ts-pattern)";
