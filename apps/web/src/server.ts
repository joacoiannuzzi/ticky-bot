import { botManager } from "@ticky-bot/bot";

// Initialize bot at server startup (runs once)
await botManager.restart().catch((error: unknown) => {
  console.error("Fatal error initializing Ticky Bot:", error);
});

// Dev-only lifecycle management
if (import.meta.hot) {
  // HMR cleanup: stop bot when module is replaced (code change)
  import.meta.hot.dispose(async () => {
    console.log("HMR: Stopping bot...");
    await botManager.stop().catch((error: unknown) => {
      console.error("Error stopping bot during HMR:", error);
    });
  });

  // Graceful shutdown on Ctrl+C in dev mode
  // (Production handles this in the root server.ts)
  const handleDevShutdown = (signal: string) => {
    process.stdout.write(
      `\nDev: Received ${signal}, starting graceful shutdown...\n`
    );
    botManager
      .stop()
      .then(() => {
        process.stdout.write("Dev: Graceful shutdown complete\n");
        process.exit(0);
      })
      .catch((error: unknown) => {
        console.error("Dev: Error during shutdown:", error);
        process.exit(1);
      });
  };

  process.on("SIGTERM", () => handleDevShutdown("SIGTERM"));
  process.on("SIGINT", () => handleDevShutdown("SIGINT"));
}

// Export the TanStack Start handler after bot initialization
export { default } from "@tanstack/react-start/server-entry";

// Export shutdown hook for production server (root server.ts)
export const shutdown = (): Promise<void> => botManager.stop();
