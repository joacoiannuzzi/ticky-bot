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
const EXCLUDED_SUFFIXES = [
  ".gen.ts",
  ".gen.tsx",
  // Files with .mutable.ts suffix are allowed to contain mutable logic
  ".mutable.ts",
];
const INCLUDED_EXTENSIONS = new Set([".ts", ".tsx"]);
const MUTATING_OBJECT_STATICS = new Set([
  "assign",
  "defineProperty",
  "defineProperties",
  "setPrototypeOf",
]);
const MUTATING_REFLECT_STATICS = new Set([
  "defineProperty",
  "deleteProperty",
  "set",
  "setPrototypeOf",
]);
const DRIZZLE_ROOT_IDENTIFIERS = new Set(["db", "_db", "tx"]);
const DRIZZLE_MUTATION_METHODS = new Set(["set", "delete"]);
const ARRAY_MUTATION_METHODS = new Set([
  "copyWithin",
  "fill",
  "pop",
  "push",
  "reverse",
  "shift",
  "sort",
  "splice",
  "unshift",
]);
const MAP_SET_MUTATION_METHODS = new Set(["add", "clear", "delete", "set"]);
const LET_DECLARATION_REGEX = /^\s*let\b/;
const VAR_DECLARATION_REGEX = /^\s*var\b/;

interface Violation {
  filePath: string;
  line: number;
  column: number;
  snippet: string;
  reason: string;
}

const shouldIgnoreFile = (filePath: string): boolean =>
  EXCLUDED_SUFFIXES.some((suffix) => filePath.endsWith(suffix));

const collectFiles = (dir: string): string[] => {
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

const createViolation = (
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

const isPropertyOrElementAccess = (
  expression: ts.Expression
): expression is ts.PropertyAccessExpression | ts.ElementAccessExpression =>
  ts.isPropertyAccessExpression(expression) ||
  ts.isElementAccessExpression(expression);

const getRootIdentifier = (expression: ts.Expression): string | null => {
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return getRootIdentifier(expression.expression);
  }
  if (ts.isElementAccessExpression(expression)) {
    return getRootIdentifier(expression.expression);
  }
  if (ts.isCallExpression(expression)) {
    return getRootIdentifier(expression.expression);
  }
  if (ts.isNonNullExpression(expression)) {
    return getRootIdentifier(expression.expression);
  }
  if (ts.isParenthesizedExpression(expression)) {
    return getRootIdentifier(expression.expression);
  }
  return null;
};

const isArrayFactoryCall = (expression: ts.Expression): boolean => {
  if (!ts.isCallExpression(expression)) {
    return false;
  }
  if (ts.isIdentifier(expression.expression)) {
    return expression.expression.text === "Array";
  }
  if (ts.isPropertyAccessExpression(expression.expression)) {
    return (
      ts.isIdentifier(expression.expression.expression) &&
      expression.expression.expression.text === "Array" &&
      expression.expression.name.text === "from"
    );
  }
  return false;
};

type MutableBindingKind = "array" | "map" | "set" | "weakmap" | "weakset";
interface MutableBinding {
  name: string;
  kind: MutableBindingKind;
}

const getBindingKind = (
  bindings: readonly MutableBinding[],
  name: string
): MutableBindingKind | null =>
  bindings.find((binding) => binding.name === name)?.kind ?? null;

const CONSTRUCTOR_TO_KIND: Record<string, MutableBindingKind> = {
  Map: "map",
  Set: "set",
  WeakMap: "weakmap",
  WeakSet: "weakset",
  Array: "array",
};

const getKindFromNewExpression = (
  initializer: ts.NewExpression
): MutableBindingKind | null => {
  const callee = initializer.expression;
  if (!ts.isIdentifier(callee)) {
    return null;
  }
  return CONSTRUCTOR_TO_KIND[callee.text] ?? null;
};

const getKindFromInitializer = (
  initializer: ts.Expression
): MutableBindingKind | null => {
  if (ts.isArrayLiteralExpression(initializer)) {
    return "array";
  }
  if (ts.isNewExpression(initializer)) {
    return getKindFromNewExpression(initializer);
  }
  if (isArrayFactoryCall(initializer)) {
    return "array";
  }
  return null;
};

const getBindingFromDeclaration = (
  node: ts.VariableDeclaration
): MutableBinding | null => {
  if (!ts.isIdentifier(node.name)) {
    return null;
  }
  const initializer = node.initializer;
  if (!initializer) {
    return null;
  }
  const kind = getKindFromInitializer(initializer);
  if (!kind) {
    return null;
  }
  return { name: node.name.text, kind };
};

const collectMutableBindings = (
  sourceFile: ts.SourceFile
): readonly MutableBinding[] => {
  const visit = (node: ts.Node): readonly MutableBinding[] => {
    const declarationBindings: readonly MutableBinding[] =
      ts.isVariableDeclaration(node)
        ? [getBindingFromDeclaration(node)].filter(
            (b): b is MutableBinding => b !== null
          )
        : [];

    const childBindings = node
      .getChildren(sourceFile)
      .flatMap((child) => visit(child));
    return declarationBindings.concat(childBindings);
  };

  return visit(sourceFile);
};

const getPropertyChain = (expression: ts.Expression): string[] => {
  if (ts.isIdentifier(expression)) {
    return [expression.text];
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return [...getPropertyChain(expression.expression), expression.name.text];
  }
  return [];
};

const isAllowedAssignment = (node: ts.BinaryExpression): boolean => {
  const left = node.left;
  if (ts.isPropertyAccessExpression(left)) {
    const chain = getPropertyChain(left);
    if (chain[0] === "document" && chain[1] === "cookie") {
      return true;
    }
    if (
      chain[0] === "window" &&
      chain[1] === "location" &&
      chain[2] === "href"
    ) {
      return true;
    }
    if (chain[0] === "location" && chain[1] === "href") {
      return true;
    }
    if (chain.length >= 2 && chain[1] === "current") {
      const root = chain[0] ?? "";
      if (root.endsWith("Ref")) {
        return true;
      }
    }
    if (left.expression.kind === ts.SyntaxKind.ThisKeyword) {
      const isInConstructor = (current?: ts.Node): boolean =>
        current
          ? ts.isConstructorDeclaration(current) ||
            isInConstructor(current.parent)
          : false;

      return isInConstructor(node);
    }
  }
  return false;
};

const isAssignmentOperator = (token: ts.SyntaxKind): boolean =>
  token >= ts.SyntaxKind.FirstAssignment &&
  token <= ts.SyntaxKind.LastAssignment;

const getVariableDeclarationViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node
): Violation[] => {
  if (!ts.isVariableDeclarationList(node)) {
    return [];
  }

  const declarationText = sourceFile
    .getFullText()
    .slice(node.getStart(sourceFile), node.getEnd());

  if (LET_DECLARATION_REGEX.test(declarationText)) {
    return [createViolation(sourceFile, node, "let is not allowed")];
  }

  if (VAR_DECLARATION_REGEX.test(declarationText)) {
    return [createViolation(sourceFile, node, "var is not allowed")];
  }

  return [];
};

const getAssignmentViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node
): Violation[] => {
  if (!ts.isBinaryExpression(node)) {
    return [];
  }

  if (
    isAssignmentOperator(node.operatorToken.kind) &&
    isPropertyOrElementAccess(node.left)
  ) {
    if (isAllowedAssignment(node)) {
      return [];
    }
    return [
      createViolation(
        sourceFile,
        node,
        "property or element assignment is not allowed"
      ),
    ];
  }

  return [];
};

const getUnaryViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node
): Violation[] => {
  if (
    !(ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
  ) {
    return [];
  }

  if (
    node.operator === ts.SyntaxKind.PlusPlusToken ||
    node.operator === ts.SyntaxKind.MinusMinusToken
  ) {
    return [
      createViolation(sourceFile, node, "increment/decrement is not allowed"),
    ];
  }

  return [];
};

const checkStaticMethodViolation = (
  callTarget: ts.Expression,
  methodName: string,
  objectName: string,
  methodSet: Set<string>
): string | null => {
  if (!ts.isIdentifier(callTarget)) {
    return null;
  }
  if (callTarget.text !== objectName) {
    return null;
  }
  if (!methodSet.has(methodName)) {
    return null;
  }
  return `${objectName}.${methodName} is not allowed`;
};

const isDrizzleCall = (
  rootIdentifier: string | null,
  methodName: string
): boolean =>
  rootIdentifier !== null &&
  DRIZZLE_ROOT_IDENTIFIERS.has(rootIdentifier) &&
  DRIZZLE_MUTATION_METHODS.has(methodName);

const checkBindingMutationViolation = (
  bindings: readonly MutableBinding[],
  rootIdentifier: string | null,
  methodName: string
): string | null => {
  if (!rootIdentifier) {
    return null;
  }
  const bindingKind = getBindingKind(bindings, rootIdentifier);
  if (!bindingKind) {
    return null;
  }
  if (bindingKind === "array" && ARRAY_MUTATION_METHODS.has(methodName)) {
    return `mutating method '${methodName}' is not allowed`;
  }
  if (bindingKind !== "array" && MAP_SET_MUTATION_METHODS.has(methodName)) {
    return `mutating method '${methodName}' is not allowed`;
  }
  return null;
};

const checkArrayLiteralMutation = (
  callTarget: ts.Expression,
  methodName: string
): string | null => {
  const isArrayLike =
    ts.isArrayLiteralExpression(callTarget) || isArrayFactoryCall(callTarget);
  if (isArrayLike && ARRAY_MUTATION_METHODS.has(methodName)) {
    return `mutating method '${methodName}' is not allowed`;
  }
  return null;
};

const getPropertyAccessViolation = (
  node: ts.CallExpression,
  bindings: readonly MutableBinding[]
): string | null => {
  if (!ts.isPropertyAccessExpression(node.expression)) {
    return null;
  }

  const methodName = node.expression.name.text;
  const callTarget = node.expression.expression;

  const objectViolation = checkStaticMethodViolation(
    callTarget,
    methodName,
    "Object",
    MUTATING_OBJECT_STATICS
  );
  if (objectViolation) {
    return objectViolation;
  }

  const reflectViolation = checkStaticMethodViolation(
    callTarget,
    methodName,
    "Reflect",
    MUTATING_REFLECT_STATICS
  );
  if (reflectViolation) {
    return reflectViolation;
  }

  const rootIdentifier = getRootIdentifier(callTarget);
  if (isDrizzleCall(rootIdentifier, methodName)) {
    return null;
  }

  const bindingViolation = checkBindingMutationViolation(
    bindings,
    rootIdentifier,
    methodName
  );
  if (bindingViolation) {
    return bindingViolation;
  }

  return checkArrayLiteralMutation(callTarget, methodName);
};

const getCallViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node,
  bindings: readonly MutableBinding[]
): Violation[] => {
  if (!ts.isCallExpression(node)) {
    return [];
  }

  const violation = getPropertyAccessViolation(node, bindings);
  if (violation) {
    return [createViolation(sourceFile, node, violation)];
  }

  return [];
};

const getMutationViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node,
  bindings: readonly MutableBinding[]
): Violation[] =>
  getVariableDeclarationViolations(sourceFile, node)
    .concat(getAssignmentViolations(sourceFile, node))
    .concat(getUnaryViolations(sourceFile, node))
    .concat(getCallViolations(sourceFile, node, bindings));

const collectViolations = (
  sourceFile: ts.SourceFile,
  node: ts.Node,
  bindings: readonly MutableBinding[]
): Violation[] => {
  const currentViolations = getMutationViolations(sourceFile, node, bindings);
  const childViolations = node
    .getChildren(sourceFile)
    .flatMap((child) => collectViolations(sourceFile, child, bindings));
  return currentViolations.concat(childViolations);
};

const findViolations = (filePath: string): Violation[] => {
  const sourceText = fs.readFileSync(filePath, "utf8");
  const scriptKind = filePath.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind
  );

  const bindings = collectMutableBindings(sourceFile);
  return collectViolations(sourceFile, sourceFile, bindings);
};

const files = collectFiles(ROOT_DIR);
const violations = files.flatMap(findViolations);

if (violations.length === 0) {
  console.log("No immutability violations found.");
  process.exit(0);
}

for (const violation of violations) {
  console.error(
    `${violation.filePath}:${violation.line}:${violation.column} ${violation.reason} ${violation.snippet}`
  );
}

process.exit(1);
