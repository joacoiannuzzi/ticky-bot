/**
 * Bot Manager - Mutable operations only.
 * The .mutable.ts suffix exempts this file from the immutability checker.
 *
 * Stores the BotContext on STATE with a Symbol.for key so every bundled
 * copy of this module shares the same bot instance (Nitro plugin, ORPC handler, SSR).
 */

import type { BotContext } from "@bot/bot/state";

/** Process-wide key for the shared BotContext reference */
const BOT_KEY = Symbol.for("ticky-bot:bot");

/** Process-wide key for the last startup error */
const ERROR_KEY = Symbol.for("ticky-bot:bot-error");

/** Process-wide key for the draining flag */
const DRAINING_KEY = Symbol.for("ticky-bot:bot-draining");

const STATE: {
  [BOT_KEY]: BotContext | null;
  [ERROR_KEY]: string | null;
  [DRAINING_KEY]: boolean;
} = {
  [BOT_KEY]: null,
  [ERROR_KEY]: null,
  [DRAINING_KEY]: false,
};

export const getSharedBot = (): BotContext | null => {
  return STATE[BOT_KEY];
};

export const setSharedBot = (bot: BotContext | null): void => {
  STATE[BOT_KEY] = bot;
};

export const getSharedError = (): string | null => {
  return STATE[ERROR_KEY];
};

export const setSharedError = (error: string | null): void => {
  STATE[ERROR_KEY] = error;
};

export const getSharedDraining = (): boolean => {
  return STATE[DRAINING_KEY];
};

export const setSharedDraining = (draining: boolean): void => {
  STATE[DRAINING_KEY] = draining;
};
