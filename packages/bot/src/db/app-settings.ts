/**
 * App Settings Store
 * Manages global and per-organization AI settings from the database
 */

import { schema } from "@ticky-bot/db";
import { decrypt } from "@ticky-bot/shared/crypto";
import { eq } from "drizzle-orm";
import type { DBClient } from "./types";

const APP_SETTING_KEYS = {
  SLACK_APP_TOKEN: "slack_app_token",
  SLACK_SIGNING_SECRET: "slack_signing_secret",
  AI_PROVIDER: "ai_provider",
  AI_API_KEY: "ai_api_key",
  AI_MODEL: "ai_model",
} as const;

export type AIProvider = "openrouter" | "openai";

const AI_PROVIDERS: readonly string[] = ["openrouter", "openai"];

export const isAIProvider = (value: unknown): value is AIProvider =>
  typeof value === "string" && AI_PROVIDERS.includes(value);

export interface AISettings {
  provider: AIProvider;
  apiKey: string | null;
  model: string | null;
}

export interface AppSettingsStore {
  getSlackAppToken: () => Promise<string | null>;
  getSlackSigningSecret: () => Promise<string | null>;
  getAISettings: () => Promise<AISettings>;
  getOrgAISettings: (organizationId: string) => Promise<AISettings | null>;
}

export const createAppSettingsStore = (db: DBClient): AppSettingsStore => {
  const getSetting = async (key: string): Promise<string | null> => {
    const setting = await db.query.appSettings.findFirst({
      where: eq(schema.appSettings.key, key),
    });
    if (!setting?.value) {
      return null;
    }
    return decrypt(setting.value);
  };

  const getSettingPlain = async (key: string): Promise<string | null> => {
    const setting = await db.query.appSettings.findFirst({
      where: eq(schema.appSettings.key, key),
    });
    return setting?.value ?? null;
  };

  return {
    getSlackAppToken: () => getSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN),
    getSlackSigningSecret: () =>
      getSetting(APP_SETTING_KEYS.SLACK_SIGNING_SECRET),
    getAISettings: async () => {
      const [provider, apiKey, model] = await Promise.all([
        getSettingPlain(APP_SETTING_KEYS.AI_PROVIDER),
        getSetting(APP_SETTING_KEYS.AI_API_KEY),
        getSettingPlain(APP_SETTING_KEYS.AI_MODEL),
      ]);
      return {
        provider: isAIProvider(provider) ? provider : "openrouter",
        apiKey,
        model,
      };
    },
    getOrgAISettings: async (organizationId: string) => {
      const settings = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, organizationId),
      });
      // Return null if custom AI is not enabled for this org
      if (!settings?.allowCustomAI) {
        return null;
      }
      // Return null if the org has no AI settings at all
      if (!(settings.aiApiKey || settings.aiProvider || settings.aiModel)) {
        return null;
      }
      return {
        provider: isAIProvider(settings.aiProvider)
          ? settings.aiProvider
          : "openrouter",
        apiKey: settings.aiApiKey ? decrypt(settings.aiApiKey) : null,
        model: settings.aiModel ?? null,
      };
    },
  };
};
