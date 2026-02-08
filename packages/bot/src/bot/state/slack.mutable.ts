/**
 * Mutable Slack app state
 * Tracks the current Slack App instance and whether it has been started.
 */

import type { DatabaseContext } from "@bot/db";
import { createSlackApp, startSlackApp, stopSlackApp } from "@bot/slack/app";
import { getErrorMessage } from "@bot/utils/errors";
import type { App } from "@slack/bolt";

interface SlackState {
  app: App | null;
  started: boolean;
}

export interface SlackManager {
  getApp: () => App | null;
  isStarted: () => boolean;
  markStarted: () => void;
  restart: (
    config: {
      appToken?: string | undefined;
      signingSecret?: string | undefined;
    },
    db: DatabaseContext,
    setupHandlersFn: () => void
  ) => Promise<void>;
  stop: () => Promise<void>;
}

export const createSlackManager = (
  getInstallation: (
    teamId: string
  ) => Promise<{ botToken: string | null; botUserId: string | null } | null>,
  options: {
    appToken?: string | undefined;
    signingSecret?: string | undefined;
  }
): SlackManager => {
  const state: SlackState = {
    app: createSlackApp({
      appToken: options.appToken,
      signingSecret: options.signingSecret,
      getInstallation,
    }),
    started: false,
  };

  return {
    getApp: () => state.app,
    isStarted: () => state.started,
    markStarted: () => {
      if (state.app) {
        state.started = true;
      }
    },
    restart: async (config, db, setupHandlersFn) => {
      console.log("🔄 SlackManager.restart() starting...");

      // 1. Stop existing Slack app
      if (state.app && state.started) {
        console.log("   Stopping existing Slack app...");
        await stopSlackApp(state.app);
        state.started = false;
      }
      state.app = null;

      // 2. Reload Slack credentials from DB
      console.log("   Loading Slack credentials from DB...");
      const dbAppToken = await db.getSlackAppToken();
      const dbSigningSecret = await db.getSlackSigningSecret();
      const appToken = config.appToken ?? dbAppToken ?? undefined;
      const signingSecret =
        config.signingSecret ?? dbSigningSecret ?? undefined;
      console.log(
        `   Credentials: appToken=${appToken ? "set" : "missing"}, signingSecret=${signingSecret ? "set" : "missing"}`
      );

      // 3. Create new Slack app
      const newApp = createSlackApp({
        appToken,
        signingSecret,
        getInstallation,
      });
      state.app = newApp;

      if (!newApp) {
        console.log("⚠️  Slack app not started: credentials not configured");
        return;
      }

      // 4. Re-register handlers & start
      setupHandlersFn();

      const startResult = await startSlackApp(newApp);
      if (startResult.isErr()) {
        console.error(
          "❌ Failed to start Slack app:",
          getErrorMessage(startResult.error)
        );
        state.app = null;
        return;
      }

      state.started = true;
      console.log("✅ Slack app restarted successfully");
    },
    stop: async () => {
      if (state.app && state.started) {
        await stopSlackApp(state.app);
        state.started = false;
      }
    },
  };
};
