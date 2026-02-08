/**
 * App Settings Store
 * Manages global application settings from the database
 */

import { schema } from "@ticky-bot/db";
import { decrypt } from "@ticky-bot/shared/crypto";
import { eq } from "drizzle-orm";
import type { DBClient } from "./types";

const APP_SETTING_KEYS = {
  SLACK_APP_TOKEN: "slack_app_token",
  SLACK_SIGNING_SECRET: "slack_signing_secret",
} as const;

export interface AppSettingsStore {
  getSlackAppToken: () => Promise<string | null>;
  getSlackSigningSecret: () => Promise<string | null>;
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

  return {
    getSlackAppToken: () => getSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN),
    getSlackSigningSecret: () =>
      getSetting(APP_SETTING_KEYS.SLACK_SIGNING_SECRET),
  };
};
