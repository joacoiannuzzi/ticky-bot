import Ajv from "ajv-draft-04";
import addFormats from "ajv-formats";
import type { Document } from "jira.js/version3/models/document";
import adfSchema from "./adf-schema.json";

const NUMERIC_PATH_REGEX = /^\d+$/;

interface ValidationError {
  instancePath: string;
}

interface ValidationErrorWithMessage extends ValidationError {
  message?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasKey<T extends string>(
  value: object,
  key: T
): value is Record<T, unknown> {
  return key in value;
}

function findMostProblematicPath(errors: ValidationError[]): string {
  const grouped = Object.groupBy(errors, (err) => err.instancePath);
  const mostProblematic = Object.entries(grouped).reduce(
    (max, [path, entries]) => {
      const count = entries?.length ?? 0;
      return count > max.count ? { path, count } : max;
    },
    { path: "", count: 0 }
  );

  return mostProblematic.path;
}

function extractNodeAtPath(doc: Document, path: string): unknown {
  const pathParts = path.split("/").filter((p) => p !== "");

  return pathParts.reduce<unknown>((node, part) => {
    if (!(isRecord(node) || Array.isArray(node))) {
      return node;
    }

    if (Array.isArray(node) && NUMERIC_PATH_REGEX.test(part)) {
      return node[Number.parseInt(part, 10)];
    }

    if (isRecord(node) && hasKey(node, part)) {
      return node[part];
    }

    return node;
  }, doc);
}

function logValidationErrors(
  errors: ValidationErrorWithMessage[],
  doc: Document
): void {
  console.error("❌ ADF Validation Failed:");

  const mostProblematicPath = findMostProblematicPath(errors);
  if (mostProblematicPath) {
    const errorCount = errors.filter(
      (err) => err.instancePath === mostProblematicPath
    ).length;
    console.error(
      `\n🔍 Most problematic path: ${mostProblematicPath} (${errorCount} errors)`
    );

    const problematicNode = extractNodeAtPath(doc, mostProblematicPath);
    console.error(
      "Problematic node structure:",
      JSON.stringify(problematicNode, null, 2)
    );
  }

  const firstErrors = errors.slice(0, 10);
  console.error("\nFirst 10 errors:");
  const errorLines = firstErrors.map(
    (err) => `  ${err.instancePath}: ${err.message ?? "unknown error"}`
  );
  if (errorLines.length > 0) {
    console.error(errorLines.join("\n"));
  }

  if (errors.length > 10) {
    console.error(`  ... and ${errors.length - 10} more errors`);
  }
}

export function validateAdf(doc: Document) {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);

  const validate = ajv.compile(adfSchema);

  const valid = validate(doc);

  if (!valid && validate.errors) {
    logValidationErrors(validate.errors, doc);
    return false;
  }

  console.log("✅ ADF is valid!");
  return true;
}
