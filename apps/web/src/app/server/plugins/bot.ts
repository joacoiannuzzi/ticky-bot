import { botManager } from "@ticky-bot/bot";
import { ResultAsync } from "neverthrow";
import { definePlugin } from "nitro";

export default definePlugin(async (nitroApp) => {
  await botManager.restart().catch((error: unknown) => {
    console.error("Fatal error initializing Ticky Bot plugin:", error);
  });

  nitroApp.hooks.hook("close", async () => {
    console.log("Shutting down Ticky Bot...");

    const stopResult = await ResultAsync.fromPromise(
      botManager.stop(),
      (error) => error
    );

    if (stopResult.isErr()) {
      console.error("Error during shutdown:", stopResult.error);
      return;
    }

    console.log("Bot stopped gracefully");
  });
});
