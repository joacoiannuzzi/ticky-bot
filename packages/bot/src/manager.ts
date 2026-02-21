/**
 * Bot Manager - Types, schemas, factory, and pure helpers.
 * Mutable STATE read/write primitives live in manager.mutable.ts.
 */

import type { BotContext } from "@bot/bot/state";
import {
  getSharedBot,
  getSharedDraining,
  getSharedError,
  setSharedBot,
  setSharedDraining,
  setSharedError,
} from "@bot/manager.mutable";
import type { AppError } from "@bot/utils/errors";
import type { Result, ResultAsync } from "neverthrow";
import { z } from "zod";

/** Zod schema for bot status */
const botStatusSchema = z.object({
  running: z.boolean(),
  draining: z.boolean(),
  error: z.string().nullable(),
  activeSessionCount: z.number(),
});

export type BotStatus = z.infer<typeof botStatusSchema>;

export interface BotManager {
  readonly getBot: () => BotContext | null;
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
  readonly restart: () => Promise<void>;
  readonly getStatus: () => BotStatus;
}

/** Zod schema to validate the BotContext shape when reading from globalThis */
export const botContextSchema = z.object({
  config: z.record(z.string(), z.unknown()),
  db: z.record(z.string(), z.unknown()),
  stop: z.instanceof(Function),
});

/** Type guard powered by the Zod schema */
export const isBotContext = (value: unknown): value is BotContext =>
  botContextSchema.safeParse(value).success;

/** Handle the result of initBot: store the bot on success, store the error on failure */
const handleInitResult = (result: Result<BotContext, AppError>): void => {
  if (result.isOk()) {
    setSharedBot(result.value);
    setSharedError(null);
  } else {
    const message = result.error.message;
    console.error("❌ Bot manager: failed to start bot:", message);
    setSharedError(message);
  }
};

export const createBotManager = (
  initBot: () => ResultAsync<BotContext, AppError>
): BotManager => {
  const stop = async (): Promise<void> => {
    const bot = getSharedBot();
    if (!bot) {
      return;
    }
    setSharedDraining(true);
    await bot.stop();
    setSharedBot(null);
    setSharedDraining(false);
    setSharedError(null);
    console.log("🛑 Bot manager: bot stopped and instance discarded");
  };

  const start = async (): Promise<void> => {
    if (getSharedBot()) {
      console.warn("⚠️  Bot manager: bot is already running");
      return;
    }
    setSharedError(null);
    const result = await initBot();
    handleInitResult(result);
  };

  const restart = async (): Promise<void> => {
    console.log("🔄 Bot manager: restarting...");
    await stop();
    await start();
  };

  return {
    getBot: getSharedBot,
    start,
    stop,
    restart,
    getStatus: () => ({
      running: getSharedBot() !== null,
      draining: getSharedDraining(),
      error: getSharedError(),
      activeSessionCount: getSharedBot()?.runtime.getActiveAgentCount() ?? 0,
    }),
  };
};
