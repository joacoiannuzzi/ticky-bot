export type { BotContext, BotStatus } from "./bot/state";

import type { BotContext } from "./bot/state";

export function initBot(): Promise<BotContext>;
