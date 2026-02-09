/**
 * Test script: Slack Bolt App Start/Stop Lifecycle
 *
 * Verifies that we can programmatically start, stop, and restart
 * a Slack Bolt App instance in Socket Mode.
 *
 * Usage:
 *   bun run packages/bot/src/scripts/test-slack-lifecycle.ts
 *
 * Requires SLACK_APP_TOKEN, SLACK_SIGNING_SECRET, and SLACK_BOT_TOKEN
 * in your .env file (or as environment variables).
 */

import path from "node:path";
import { App, type CodedError } from "@slack/bolt";
import dotenv from "dotenv";

// Load .env from monorepo root
dotenv.config({ path: path.resolve(import.meta.dirname, "../../../../.env") });

const SLACK_APP_TOKEN = process.env.SLACK_APP_TOKEN;
const SLACK_SIGNING_SECRET = process.env.SLACK_SIGNING_SECRET;
const SLACK_BOT_TOKEN = process.env.SLACK_BOT_TOKEN;

if (!(SLACK_APP_TOKEN && SLACK_SIGNING_SECRET && SLACK_BOT_TOKEN)) {
  console.error(
    "❌ Missing required env vars: SLACK_APP_TOKEN, SLACK_SIGNING_SECRET, SLACK_BOT_TOKEN"
  );
  process.exit(1);
}

const createApp = (): App =>
  new App({
    token: SLACK_BOT_TOKEN,
    appToken: SLACK_APP_TOKEN,
    signingSecret: SLACK_SIGNING_SECRET,
    socketMode: true,
  });

const handleAppError = (error: CodedError): Promise<void> => {
  console.error("  ⚠️  App error event:", error.message);
  return Promise.resolve();
};

/**
 * Register event handlers on a Slack App instance.
 * Called on every fresh instance so handlers survive restarts.
 */
const setupHandlers = (app: App): void => {
  // Respond to @mentions
  app.event("app_mention", async ({ event, say }) => {
    console.log(`  📨 Got app_mention from ${event.user}: "${event.text}"`);
    await say({
      text: `Hey <@${event.user}>! I heard you. (test lifecycle handler)`,
      thread_ts: event.ts,
    });
  });

  // Respond to direct messages
  app.message(async ({ message, say }) => {
    if ("user" in message && "text" in message) {
      console.log(`  💬 Got DM from ${message.user}: "${message.text}"`);
      await say({
        text: `Echo: ${message.text} (test lifecycle handler)`,
      });
    }
  });

  // Slash command
  app.command("/ping", async ({ ack, respond }) => {
    await ack();
    console.log("  🏓 Got /ping command");
    await respond("pong! (test lifecycle handler)");
  });

  console.log("  📋 Handlers registered: app_mention, message, /ping");
};

// --- Single-instance app manager (mirrors the real botManager pattern) ---
interface AppManager {
  readonly getApp: () => App | null;
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
}

const createAppManager = (): AppManager => {
  const state: { app: App | null } = { app: null };

  return {
    getApp: () => state.app,

    async start() {
      if (state.app) {
        console.warn("  ⚠️  App already running, stop it first");
        return;
      }

      const app = createApp();
      app.error(handleAppError);
      setupHandlers(app);

      const t = Date.now();
      await app.start();
      console.log(`  ✅ Started in ${Date.now() - t}ms`);

      state.app = app;
    },

    async stop() {
      if (!state.app) {
        console.warn("  ⚠️  No app to stop");
        return;
      }

      const t = Date.now();
      await state.app.stop();
      console.log(`  ✅ Stopped in ${Date.now() - t}ms`);

      // Discard the old instance
      state.app = null;
    },
  };
};

const PORT = 4444;

interface Status {
  readonly running: boolean;
  readonly cycle: number;
}

let toggleCount = 0;

const getStatus = (manager: AppManager): Status => ({
  running: manager.getApp() !== null,
  cycle: toggleCount,
});

const logStatus = (status: Status): void => {
  console.log(`  status: ${status.running ? "🟢 RUNNING" : "🔴 STOPPED"}`);
};

const handleToggle = async (manager: AppManager): Promise<Response> => {
  toggleCount += 1;
  const wasRunning = manager.getApp() !== null;

  if (wasRunning) {
    console.log(`\n🛑 [cycle ${toggleCount}] Stopping app...`);
    await manager.stop();
  } else {
    console.log(`\n🚀 [cycle ${toggleCount}] Starting app...`);
    await manager.start();
  }

  const status = getStatus(manager);
  logStatus(status);
  return Response.json({
    action: wasRunning ? "stopped" : "started",
    ...status,
  });
};

const handleStop = async (manager: AppManager): Promise<Response> => {
  if (!manager.getApp()) {
    return Response.json(
      { error: "already stopped", ...getStatus(manager) },
      { status: 400 }
    );
  }
  toggleCount += 1;
  console.log(`\n🛑 [cycle ${toggleCount}] Stopping app...`);
  await manager.stop();
  const status = getStatus(manager);
  logStatus(status);
  return Response.json({ action: "stopped", ...status });
};

const handleStart = async (manager: AppManager): Promise<Response> => {
  if (manager.getApp()) {
    return Response.json(
      { error: "already running", ...getStatus(manager) },
      { status: 400 }
    );
  }
  toggleCount += 1;
  console.log(`\n🚀 [cycle ${toggleCount}] Starting app...`);
  await manager.start();
  const status = getStatus(manager);
  logStatus(status);
  return Response.json({ action: "started", ...status });
};

const notFoundResponse = (): Response =>
  Response.json(
    {
      endpoints: {
        "GET  /status": "current bot state",
        "POST /toggle": "toggle start/stop",
        "POST /start": "explicit start",
        "POST /stop": "explicit stop",
      },
    },
    { status: 404 }
  );

const createRouter =
  (manager: AppManager) =>
  (req: Request): Promise<Response> | Response => {
    const { pathname } = new URL(req.url);

    if (pathname === "/status") {
      return Response.json(getStatus(manager));
    }
    if (req.method === "POST" && pathname === "/toggle") {
      return handleToggle(manager);
    }
    if (req.method === "POST" && pathname === "/stop") {
      return handleStop(manager);
    }
    if (req.method === "POST" && pathname === "/start") {
      return handleStart(manager);
    }
    return notFoundResponse();
  };

const run = async (): Promise<void> => {
  const manager = createAppManager();

  // Start the Slack app initially
  console.log("🚀 [initial] Starting Slack app...");
  await manager.start();
  logStatus(getStatus(manager));

  // biome-ignore lint/correctness/noUndeclaredVariables: Bun global is available at runtime
  const server = Bun.serve({
    port: PORT,
    fetch: createRouter(manager),
  });

  console.log(
    `\n🌐 Control server listening on http://localhost:${server.port}`
  );
  console.log("   GET  /status  — current bot state");
  console.log("   POST /toggle  — toggle start/stop");
  console.log("   POST /start   — explicit start");
  console.log("   POST /stop    — explicit stop");
  console.log(
    `\n   Try: curl -X POST http://localhost:${server.port}/toggle\n`
  );
};

run().catch((error: unknown) => {
  console.error("\n❌ Fatal error:", error);
  process.exit(1);
});
