import { auth } from "@ticky-bot/auth";

/** Minimal interface for the bot manager (avoids importing @ticky-bot/bot) */
export interface BotManagerRef {
  readonly getStatus: () => {
    readonly running: boolean;
    readonly draining: boolean;
    readonly error: string | null;
    readonly activeSessionCount: number;
  };
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
  readonly restart: () => Promise<void>;
}

export async function createContext({
  req,
  botManager,
}: {
  req: Request;
  botManager?: BotManagerRef;
}) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });
  return {
    session,
    req,
    botManager: botManager ?? null,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
