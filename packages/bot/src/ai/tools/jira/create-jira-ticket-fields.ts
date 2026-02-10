import { buildAdfFromMarkdown } from "@bot/jira/adf";
import type { FieldInfo } from "@bot/jira/metadata-fields";
import type { Document } from "jira.js/version3/models/document";
import { z } from "zod";

const ACCEPTANCE_FIELD_PATTERN = /acceptance|definition of done|dod/i;
const EPIC_LINK_FIELD_PATTERN = /epic link/i;
const RICH_TEXT_CUSTOM_TYPES = ["textarea", "richtext", "richtextfield"];

// Zod schema for ADF document structure
const adfDocumentSchema = z.object({
  type: z.literal("doc"),
  content: z.array(z.unknown()),
});

const isAdfDocument = (value: unknown): value is Document =>
  adfDocumentSchema.safeParse(value).success;

const buildAdfFromValues = (value: string | readonly string[]): Document => {
  const markdown = Array.isArray(value)
    ? value.map((item) => `- ${item}`).join("\n")
    : `${value}`;
  return buildAdfFromMarkdown(markdown);
};

const findFieldByName = (
  fields: readonly FieldInfo[],
  pattern: RegExp
): FieldInfo | undefined => fields.find((field) => pattern.test(field.name));

const isRichTextField = (field: FieldInfo): boolean => {
  if (field.key === "environment") {
    return true;
  }

  if (!field.customType) {
    return false;
  }

  const customType = field.customType.toLowerCase();
  return RICH_TEXT_CUSTOM_TYPES.some((type) => customType.includes(type));
};

const buildAdfFieldKeys = (fields: readonly FieldInfo[]): Set<string> =>
  new Set(fields.filter(isRichTextField).map((field) => field.key));

const buildEpicOverrides = (
  epicField: FieldInfo | undefined,
  epicKey: string | undefined
): Record<string, unknown> => {
  if (!(epicField && epicKey)) {
    return {};
  }

  if (epicField.key === "parent") {
    return { parent: { key: epicKey } };
  }

  return { [epicField.key]: epicKey };
};

const buildAcceptanceOverrides = (
  acceptanceField: FieldInfo | undefined,
  acceptanceCriteria: string[] | undefined
): Record<string, unknown> => {
  if (!(acceptanceField && acceptanceCriteria?.length)) {
    return {};
  }

  return {
    [acceptanceField.key]: buildAdfFromValues(acceptanceCriteria),
  };
};

const buildArrayFieldKeys = (fields: readonly FieldInfo[]): Set<string> =>
  new Set(
    fields.filter((field) => field.type === "array").map((field) => field.key)
  );

const wrapAsArray = (value: unknown): unknown =>
  Array.isArray(value) ? value : [value];

const normalizeCustomFields = (
  customFields: Record<string, unknown>,
  adfFieldKeys: Set<string>,
  arrayFieldKeys: Set<string>
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(customFields).map(([key, value]) => {
      // Ensure array-type fields always receive an array value
      const normalizedValue =
        arrayFieldKeys.has(key) && !Array.isArray(value)
          ? wrapAsArray(value)
          : value;

      if (!adfFieldKeys.has(key) || isAdfDocument(normalizedValue)) {
        return [key, normalizedValue];
      }

      if (typeof normalizedValue === "string") {
        return [key, buildAdfFromValues(normalizedValue)];
      }

      if (
        Array.isArray(normalizedValue) &&
        normalizedValue.every((item) => typeof item === "string")
      ) {
        return [key, buildAdfFromValues(normalizedValue)];
      }

      return [key, normalizedValue];
    })
  );

export const applyFieldOverrides = <
  T extends {
    acceptanceCriteria?: string[] | undefined;
    customFields?: Record<string, unknown> | undefined;
    epicKey?: string | undefined;
  },
>(params: {
  input: T;
  fields: readonly FieldInfo[];
}): {
  acceptanceCriteria: string[] | undefined;
  customFields: Record<string, unknown> | undefined;
} => {
  const { input, fields } = params;
  const acceptanceField = findFieldByName(fields, ACCEPTANCE_FIELD_PATTERN);
  const epicField = fields.find(
    (field) =>
      field.key === "parent" || EPIC_LINK_FIELD_PATTERN.test(field.name)
  );
  const adfFieldKeys = buildAdfFieldKeys(fields);
  const arrayFieldKeys = buildArrayFieldKeys(fields);
  const epicOverrides = buildEpicOverrides(epicField, input.epicKey);
  const acceptanceOverrides = buildAcceptanceOverrides(
    acceptanceField,
    input.acceptanceCriteria
  );
  const customFields: Record<string, unknown> = {
    ...(input.customFields ?? {}),
    ...epicOverrides,
    ...acceptanceOverrides,
  };
  const normalizedAdfFieldKeys =
    acceptanceField && input.acceptanceCriteria?.length
      ? new Set([...adfFieldKeys, acceptanceField.key])
      : adfFieldKeys;
  const normalizedCustomFields = normalizeCustomFields(
    customFields,
    normalizedAdfFieldKeys,
    arrayFieldKeys
  );
  const acceptanceCriteria =
    acceptanceField && input.acceptanceCriteria?.length
      ? []
      : input.acceptanceCriteria;

  return {
    acceptanceCriteria,
    customFields: Object.keys(normalizedCustomFields).length
      ? normalizedCustomFields
      : undefined,
  };
};
