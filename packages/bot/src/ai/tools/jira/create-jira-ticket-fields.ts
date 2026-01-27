import { buildAdfFromMarkdown } from "@bot/jira/adf";
import type { FieldInfo } from "@bot/jira/metadata-fields";
import type { Document } from "jira.js/version3/models/document";

const ACCEPTANCE_FIELD_PATTERN = /acceptance|definition of done|dod/i;
const EPIC_LINK_FIELD_PATTERN = /epic link/i;
const RICH_TEXT_CUSTOM_TYPES = ["textarea", "richtext", "richtextfield"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isAdfDocument = (value: unknown): value is Document =>
  isRecord(value) && value.type === "doc" && Array.isArray(value.content);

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

const normalizeCustomFields = (
  customFields: Record<string, unknown>,
  adfFieldKeys: Set<string>
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(customFields).map(([key, value]) => {
      if (!adfFieldKeys.has(key) || isAdfDocument(value)) {
        return [key, value];
      }

      if (typeof value === "string") {
        return [key, buildAdfFromValues(value)];
      }

      if (
        Array.isArray(value) &&
        value.every((item) => typeof item === "string")
      ) {
        return [key, buildAdfFromValues(value)];
      }

      return [key, value];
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
  const customFields: Record<string, unknown> = {
    ...(input.customFields ?? {}),
  };

  if (input.epicKey && epicField) {
    if (epicField.key === "parent") {
      customFields.parent = { key: input.epicKey };
    } else {
      customFields[epicField.key] = input.epicKey;
    }
  }

  if (acceptanceField && input.acceptanceCriteria?.length) {
    customFields[acceptanceField.key] = buildAdfFromValues(
      input.acceptanceCriteria
    );
    adfFieldKeys.add(acceptanceField.key);
  }

  const normalizedCustomFields = normalizeCustomFields(
    customFields,
    adfFieldKeys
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
