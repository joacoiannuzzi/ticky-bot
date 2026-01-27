import { initBot } from "@ticky-bot/bot";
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

    try {
      await bot.stop();
      console.log("✅ Bot stopped gracefully");
    } catch (error) {
      console.error("❌ Error during shutdown:", error);
    }
  });
});
