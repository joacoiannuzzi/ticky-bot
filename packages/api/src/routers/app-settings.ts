import { db, schema } from "@ticky-bot/db";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { eq } from "drizzle-orm";

export const APP_SETTING_KEYS = {
  SLACK_APP_TOKEN: "slack_app_token",
  SLACK_SIGNING_SECRET: "slack_signing_secret",
  AI_PROVIDER: "ai_provider",
  AI_API_KEY: "ai_api_key",
  AI_MODEL: "ai_model",
} as const;

export type AppSettingKey =
  (typeof APP_SETTING_KEYS)[keyof typeof APP_SETTING_KEYS];

export const getSettingEncrypted = async (
  key: AppSettingKey
): Promise<string | null> => {
  const setting = await db.query.appSettings.findFirst({
    where: eq(schema.appSettings.key, key),
  });
  if (!setting?.value) {
    return null;
  }
  return decrypt(setting.value);
};

export const getSettingPlain = async (
  key: AppSettingKey
): Promise<string | null> => {
  const setting = await db.query.appSettings.findFirst({
    where: eq(schema.appSettings.key, key),
  });
  return setting?.value ?? null;
};

export const setSettingEncrypted = async (
  key: AppSettingKey,
  value: string
): Promise<void> => {
  const encryptedValue = encrypt(value);
  await db
    .insert(schema.appSettings)
    .values({
      key,
      value: encryptedValue,
    })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: {
        value: encryptedValue,
        updatedAt: new Date(),
      },
    });
};

export const setSettingPlain = async (
  key: AppSettingKey,
  value: string
): Promise<void> => {
  await db
    .insert(schema.appSettings)
    .values({
      key,
      value,
    })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    });
};

export const deleteSetting = async (key: AppSettingKey): Promise<void> => {
  await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
};
