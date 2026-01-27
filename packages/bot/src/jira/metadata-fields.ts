import { z } from "zod";

export interface FieldInfo {
  readonly key: string;
  readonly name: string;
  readonly required: boolean;
  readonly type: string;
  readonly allowedValues?: readonly {
    readonly id?: string;
    readonly name?: string;
    readonly value?: string;
  }[];
  readonly customFieldId?: string;
  readonly customType?: string;
}

const isSystemField = (fieldKey: string): boolean =>
  fieldKey === "project" ||
  fieldKey === "summary" ||
  fieldKey === "description" ||
  fieldKey === "issuetype";

const allowedValueSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().optional(),
    value: z.string().optional(),
  })
  .passthrough();

const fieldDataSchema = z
  .object({
    name: z.string(),
    required: z.boolean(),
    schema: z
      .object({
        type: z.string().optional(),
        custom: z.string().optional(),
        customId: z.number().optional(),
      })
      .optional(),
    allowedValues: z.array(allowedValueSchema).optional(),
  })
  .passthrough();

type FieldData = z.infer<typeof fieldDataSchema>;

const parseFieldData = (fieldDataUnknown: unknown): FieldData | null => {
  const result = fieldDataSchema.safeParse(fieldDataUnknown);
  return result.success ? result.data : null;
};

const parseFieldInfo = (fieldKey: string, fieldData: FieldData): FieldInfo => {
  const allowedValues = fieldData.allowedValues?.map((value) => ({
    ...(value.id !== undefined ? { id: value.id } : {}),
    ...(value.name !== undefined ? { name: value.name } : {}),
    ...(value.value !== undefined ? { value: value.value } : {}),
  }));

  return {
    key: fieldKey,
    name: fieldData.name,
    required: fieldData.required,
    type: fieldData.schema?.type || "string",
    ...(allowedValues && { allowedValues }),
    ...(fieldData.schema?.customId && {
      customFieldId: fieldData.schema.customId.toString(),
    }),
    ...(fieldData.schema?.custom && { customType: fieldData.schema.custom }),
  };
};

export const parseIssueTypeFields = (
  fields: Record<string, unknown>
): {
  requiredFields: FieldInfo[];
  optionalFields: FieldInfo[];
} => {
  const fieldEntries = Object.entries(fields)
    .filter(([fieldKey]) => !isSystemField(fieldKey))
    .map(([fieldKey, fieldDataUnknown]) => ({
      fieldKey,
      fieldData: parseFieldData(fieldDataUnknown),
    }))
    .filter(
      (entry): entry is { fieldKey: string; fieldData: FieldData } =>
        entry.fieldData !== null
    )
    .map(({ fieldKey, fieldData }) => parseFieldInfo(fieldKey, fieldData));

  const requiredFields = fieldEntries.filter((field) => field.required);
  const optionalFields = fieldEntries.filter((field) => !field.required);

  return { requiredFields, optionalFields };
};
