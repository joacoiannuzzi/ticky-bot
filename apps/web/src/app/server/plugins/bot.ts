import { initBot } from "@ticky-bot/bot";
import { ResultAsync } from "neverthrow";
import { definePlugin } from "nitro";

export default definePlugin(async (nitroApp) => {
  const bot = await initBot().catch((error) => {
    console.error("Fatal error initializing Ticky Bot plugin:", error);
  });

  nitroApp.hooks.hook("close", async () => {
    console.log("🛑 Shutting down Ticky Bot...");

    if (!bot) {
      console.warn("Bot was not initialized; skipping shutdown.");
      return;
    }

    const stopResult = await ResultAsync.fromPromise(
      bot.stop(),
      (error) => error
    );

    if (stopResult.isErr()) {
      console.error("❌ Error during shutdown:", stopResult.error);
      return;
    }

    console.log("✅ Bot stopped gracefully");
  });
});
