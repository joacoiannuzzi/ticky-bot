import ts from "typescript";
import {
  collectFiles,
  createViolation,
  parseFile,
  type Violation,
  visitNodes,
} from "./utils";

const isAsConst = (node: ts.AsExpression, sourceFile: ts.SourceFile): boolean =>
  node.type.getText(sourceFile).trim() === "const";

const checkNode =
  (sourceFile: ts.SourceFile) =>
  (node: ts.Node): Violation[] => {
    if (ts.isAsExpression(node) && !isAsConst(node, sourceFile)) {
      return [createViolation(sourceFile, node, "type assertion (as Type)")];
    }
    if (ts.isTypeAssertionExpression(node)) {
      return [createViolation(sourceFile, node, "type assertion (<Type>)")];
    }
    return [];
  };

export const findViolations = (filePath: string): Violation[] => {
  const sourceFile = parseFile(filePath);
  return visitNodes(sourceFile, checkNode(sourceFile));
};

export const run = (): Violation[] => collectFiles().flatMap(findViolations);

export const name = "no-casts";
export const description =
  "Disallows type assertions (as Type) except 'as const'";
