import { db, schema } from "@ticky-bot/db";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { eq } from "drizzle-orm";
import z from "zod";

import { adminProcedure } from "../index";
import { getBotStatus, triggerBotRestart } from "./bot-restart.mutable";

// Keys for app settings
const APP_SETTING_KEYS = {
  SLACK_APP_TOKEN: "slack_app_token",
  SLACK_SIGNING_SECRET: "slack_signing_secret",
} as const;

type AppSettingKey = (typeof APP_SETTING_KEYS)[keyof typeof APP_SETTING_KEYS];

const getSetting = async (key: AppSettingKey): Promise<string | null> => {
  const setting = await db.query.appSettings.findFirst({
    where: eq(schema.appSettings.key, key),
  });
  if (!setting?.value) {
    return null;
  }
  return decrypt(setting.value);
};

const setSetting = async (key: AppSettingKey, value: string): Promise<void> => {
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

const deleteSetting = async (key: AppSettingKey): Promise<void> => {
  await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
};

export const adminRouter = {
  // Get current Slack app settings (returns whether they're configured, not the values)
  getSlackAppSettings: adminProcedure.handler(async () => {
    const appToken = await getSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN);
    const signingSecret = await getSetting(
      APP_SETTING_KEYS.SLACK_SIGNING_SECRET
    );

    return {
      appTokenConfigured: Boolean(appToken),
      signingSecretConfigured: Boolean(signingSecret),
    };
  }),

  // Set Slack app settings
  setSlackAppSettings: adminProcedure
    .input(
      z.object({
        appToken: z.string().min(1).optional(),
        signingSecret: z.string().min(1).optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.appToken) {
        await setSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN, input.appToken);
      }
      if (input.signingSecret) {
        await setSetting(
          APP_SETTING_KEYS.SLACK_SIGNING_SECRET,
          input.signingSecret
        );
      }

      // Restart bot in background to pick up new settings
      triggerBotRestart();

      return { success: true };
    }),

  // Delete Slack app settings
  deleteSlackAppSettings: adminProcedure
    .input(
      z.object({
        appToken: z.boolean().optional(),
        signingSecret: z.boolean().optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.appToken) {
        await deleteSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN);
      }
      if (input.signingSecret) {
        await deleteSetting(APP_SETTING_KEYS.SLACK_SIGNING_SECRET);
      }

      // Restart bot in background to pick up removed settings
      triggerBotRestart();

      return { success: true };
    }),

  // Get bot status
  getBotStatus: adminProcedure.handler(() => {
    return getBotStatus();
  }),

  // Manually restart the bot
  restartBot: adminProcedure.handler(() => {
    triggerBotRestart();
    return { success: true };
  }),
};

// Export helper functions for the bot to use
export const getSlackAppTokenFromDb = (): Promise<string | null> =>
  getSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN);

export const getSlackSigningSecretFromDb = (): Promise<string | null> =>
  getSetting(APP_SETTING_KEYS.SLACK_SIGNING_SECRET);
