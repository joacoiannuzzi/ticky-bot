import { createServerFn } from "@tanstack/react-start";
import { env } from "@ticky-bot/env/server";

export type AppMode = "standalone" | "multiple";

export interface AppConfig {
  appMode: AppMode;
}

export const getAppConfig = createServerFn({ method: "GET" }).handler(
  (): AppConfig => ({
    appMode: env.APP_MODE,
  })
);
