import Ajv from "ajv-draft-04";
import addFormats from "ajv-formats";
import type { Document } from "jira.js/version3/models/document";
import { z } from "zod";
import adfSchema from "./adf-schema.json";

const NUMERIC_PATH_REGEX = /^\d+$/;

interface ValidationError {
  instancePath: string;
}

interface ValidationErrorWithMessage extends ValidationError {
  message?: string;
}

// Zod schema for traversable node (object or array)
const recordSchema = z.record(z.string(), z.unknown());

const getPropertyValue = (node: unknown, key: string): unknown => {
  const parsed = recordSchema.safeParse(node);
  return parsed.success ? parsed.data[key] : undefined;
};

function findMostProblematicPath(errors: ValidationError[]): string {
  const uniquePaths = [...new Set(errors.map((err) => err.instancePath))];

  const mostProblematic = uniquePaths.reduce(
    (max, path) => {
      const count = errors.filter((err) => err.instancePath === path).length;
      return count > max.count ? { path, count } : max;
    },
    { path: "", count: 0 }
  );

  return mostProblematic.path;
}

function extractNodeAtPath(doc: Document, path: string): unknown {
  const pathParts = path.split("/").filter((p) => p !== "");

  return pathParts.reduce<unknown>((node, part) => {
    // Handle array access with numeric index
    if (Array.isArray(node) && NUMERIC_PATH_REGEX.test(part)) {
      return node[Number.parseInt(part, 10)];
    }

    // Handle object property access
    const value = getPropertyValue(node, part);
    return value !== undefined ? value : node;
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
