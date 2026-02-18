import { botManager } from "@ticky-bot/bot";

// Initialize bot at server startup (runs once)
await botManager.restart().catch((error: unknown) => {
  console.error("Fatal error initializing Ticky Bot:", error);
});

// Hot module replacement cleanup (dev only)
if (import.meta.hot) {
  import.meta.hot.dispose(async () => {
    console.log("HMR: Stopping bot...");
    await botManager.stop().catch((error: unknown) => {
      console.error("Error stopping bot during HMR:", error);
    });
  });
}

// Export the TanStack Start handler after bot initialization
export { default } from "@tanstack/react-start/server-entry";
