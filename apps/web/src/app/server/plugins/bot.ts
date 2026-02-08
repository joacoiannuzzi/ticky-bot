import {
  registerBotRestartCallback,
  registerBotStatusCallback,
} from "@ticky-bot/api";
import { initBot } from "@ticky-bot/bot";
import { ResultAsync } from "neverthrow";
import { definePlugin } from "nitro";

import {
  botManager,
  getBotStatus,
  restartSlack,
  setBotInstance,
} from "./bot-state.mutable";

// Register callbacks with the API layer
registerBotRestartCallback(() => restartSlack());
registerBotStatusCallback(() => getBotStatus());

export default definePlugin(async (nitroApp) => {
  const bot = await initBot().catch((error) => {
    console.error("Fatal error initializing Ticky Bot plugin:", error);
  });

  if (bot) {
    setBotInstance(bot);
  }

  nitroApp.hooks.hook("close", async () => {
    console.log("🛑 Shutting down Ticky Bot...");

    const currentBot = botManager.bot;
    if (!currentBot) {
      console.warn("Bot was not initialized; skipping shutdown.");
      return;
    }

    const stopResult = await ResultAsync.fromPromise(
      currentBot.stop(),
      (error) => error
    );

    if (stopResult.isErr()) {
      console.error("❌ Error during shutdown:", stopResult.error);
      return;
    }

    console.log("✅ Bot stopped gracefully");
  });
});
