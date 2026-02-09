/**
 * Bot Manager - Mutable operations only.
 * The .mutable.ts suffix exempts this file from the immutability checker.
 *
 * Stores the BotContext on globalThis with a Symbol.for key so every bundled
 * copy of this module shares the same bot instance (Nitro plugin, ORPC handler, SSR).
 */

import type { BotContext } from "@bot/bot/state";
import { isBotContext } from "@bot/manager";

/** Process-wide key for the shared BotContext reference */
const BOT_KEY = Symbol.for("ticky-bot:bot");

/** Process-wide key for the last startup error */
const ERROR_KEY = Symbol.for("ticky-bot:bot-error");

/** Read the shared bot reference from globalThis */
export const getSharedBot = (): BotContext | null => {
  const value: unknown = Reflect.get(globalThis, BOT_KEY);
  return isBotContext(value) ? value : null;
};

/** Write the shared bot reference to globalThis */
export const setSharedBot = (bot: BotContext | null): void => {
  if (bot) {
    Reflect.set(globalThis, BOT_KEY, bot);
  } else {
    Reflect.deleteProperty(globalThis, BOT_KEY);
  }
};

/** Read the last startup error from globalThis */
export const getSharedError = (): string | null => {
  const value: unknown = Reflect.get(globalThis, ERROR_KEY);
  return typeof value === "string" ? value : null;
};

/** Write (or clear) the last startup error on globalThis */
export const setSharedError = (error: string | null): void => {
  if (error) {
    Reflect.set(globalThis, ERROR_KEY, error);
  } else {
    Reflect.deleteProperty(globalThis, ERROR_KEY);
  }
};
