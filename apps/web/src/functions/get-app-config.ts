import { createServerFn } from "@tanstack/react-start";
import { env } from "@ticky-bot/env/server";

export type AppMode = "standalone" | "multiple";

export interface AppConfig {
  readonly appMode: AppMode;
  readonly emailEnabled: boolean;
}

export const getAppConfig = createServerFn({ method: "GET" }).handler(
  (): AppConfig => ({
    appMode: env.APP_MODE,
    emailEnabled: typeof env.RESEND_API_KEY === "string",
  })
);
