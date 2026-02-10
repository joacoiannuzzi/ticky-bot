import { ORPCError } from "@orpc/server";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { decrypt, encrypt } from "@ticky-bot/shared/crypto";
import { eq } from "drizzle-orm";
import z from "zod";

import type { BotManagerRef } from "../context";
import { adminProcedure } from "../index";

const isStandaloneMode = env.APP_MODE === "standalone";

// Keys for app settings
const APP_SETTING_KEYS = {
  SLACK_APP_TOKEN: "slack_app_token",
  SLACK_SIGNING_SECRET: "slack_signing_secret",
  AI_PROVIDER: "ai_provider",
  AI_API_KEY: "ai_api_key",
  AI_MODEL: "ai_model",
} as const;

type AppSettingKey = (typeof APP_SETTING_KEYS)[keyof typeof APP_SETTING_KEYS];

const getSettingEncrypted = async (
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

const getSettingPlain = async (key: AppSettingKey): Promise<string | null> => {
  const setting = await db.query.appSettings.findFirst({
    where: eq(schema.appSettings.key, key),
  });
  return setting?.value ?? null;
};

const setSettingEncrypted = async (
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

const setSettingPlain = async (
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

const deleteSetting = async (key: AppSettingKey): Promise<void> => {
  await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
};

/** Throws if the bot manager was not injected into context */
const requireBotManager = (ref: BotManagerRef | null): BotManagerRef => {
  if (!ref) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Bot manager not available",
    });
  }
  return ref;
};

// AI Provider schema
const aiProviderSchema = z.enum(["openrouter", "openai"]);

export const adminRouter = {
  // Get current Slack app settings (returns whether they're configured, not the values)
  getSlackAppSettings: adminProcedure.handler(async () => {
    const appToken = await getSettingEncrypted(
      APP_SETTING_KEYS.SLACK_APP_TOKEN
    );
    const signingSecret = await getSettingEncrypted(
      APP_SETTING_KEYS.SLACK_SIGNING_SECRET
    );

    return {
      appTokenConfigured: Boolean(appToken),
      signingSecretConfigured: Boolean(signingSecret),
      ...(isStandaloneMode
        ? {
            envAppTokenConfigured: Boolean(env.SLACK_APP_TOKEN),
            envSigningSecretConfigured: Boolean(env.SLACK_SIGNING_SECRET),
          }
        : {}),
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
        await setSettingEncrypted(
          APP_SETTING_KEYS.SLACK_APP_TOKEN,
          input.appToken
        );
      }
      if (input.signingSecret) {
        await setSettingEncrypted(
          APP_SETTING_KEYS.SLACK_SIGNING_SECRET,
          input.signingSecret
        );
      }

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

      return { success: true };
    }),

  // Get AI settings (returns whether configured and current values for non-sensitive fields)
  getAISettings: adminProcedure.handler(async () => {
    const [provider, apiKey, model] = await Promise.all([
      getSettingPlain(APP_SETTING_KEYS.AI_PROVIDER),
      getSettingEncrypted(APP_SETTING_KEYS.AI_API_KEY),
      getSettingPlain(APP_SETTING_KEYS.AI_MODEL),
    ]);

    const envApiKey = env.AI_API_KEY;

    return {
      provider: aiProviderSchema.catch("openrouter").parse(provider),
      apiKeyConfigured: Boolean(apiKey),
      model: model ?? null,
      ...(isStandaloneMode
        ? {
            envProvider: env.AI_PROVIDER,
            envApiKeyConfigured: Boolean(envApiKey),
            envModel: env.AI_MODEL ?? null,
          }
        : {}),
    };
  }),

  // Set AI settings
  setAISettings: adminProcedure
    .input(
      z.object({
        provider: aiProviderSchema.optional(),
        apiKey: z.string().min(1).optional(),
        model: z.string().min(1).optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.provider) {
        await setSettingPlain(APP_SETTING_KEYS.AI_PROVIDER, input.provider);
      }
      if (input.apiKey) {
        await setSettingEncrypted(APP_SETTING_KEYS.AI_API_KEY, input.apiKey);
      }
      if (input.model) {
        await setSettingPlain(APP_SETTING_KEYS.AI_MODEL, input.model);
      }

      return { success: true };
    }),

  // Delete AI settings
  deleteAISettings: adminProcedure
    .input(
      z.object({
        apiKey: z.boolean().optional(),
        model: z.boolean().optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.apiKey) {
        await deleteSetting(APP_SETTING_KEYS.AI_API_KEY);
      }
      if (input.model) {
        await deleteSetting(APP_SETTING_KEYS.AI_MODEL);
      }

      return { success: true };
    }),

  // ── Bot lifecycle ──────────────────────────────────────────────────────

  getBotStatus: adminProcedure.handler(({ context }) => {
    return requireBotManager(context.botManager).getStatus();
  }),

  startBot: adminProcedure.handler(async ({ context }) => {
    const manager = requireBotManager(context.botManager);
    await manager.start();
    return manager.getStatus();
  }),

  stopBot: adminProcedure.handler(async ({ context }) => {
    const manager = requireBotManager(context.botManager);
    await manager.stop();
    return manager.getStatus();
  }),

  restartBot: adminProcedure.handler(async ({ context }) => {
    const manager = requireBotManager(context.botManager);
    await manager.restart();
    return manager.getStatus();
  }),
};

// Export helper functions for the bot to use
export const getSlackAppTokenFromDb = (): Promise<string | null> =>
  getSettingEncrypted(APP_SETTING_KEYS.SLACK_APP_TOKEN);

export const getSlackSigningSecretFromDb = (): Promise<string | null> =>
  getSettingEncrypted(APP_SETTING_KEYS.SLACK_SIGNING_SECRET);
