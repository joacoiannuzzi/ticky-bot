/**
 * Runtime State
 * Holds mutable runtime state (in-memory, not persisted)
 * All mutable state in the bot should be managed here
 *
 * Note: This module intentionally uses direct mutation (Map.set/delete)
 * since RuntimeState is the designated container for mutable state.
 */

type TimerId = ReturnType<typeof setTimeout>;

export interface ReactionTracker {
  readonly hasReaction: (key: string) => boolean;
  readonly setInterval: (key: string, intervalId: TimerId) => void;
  readonly getInterval: (key: string) => TimerId | undefined;
  readonly deleteInterval: (key: string) => void;
  readonly setTimeout: (key: string, timeoutId: TimerId) => void;
  readonly getTimeout: (key: string) => TimerId | undefined;
  readonly deleteTimeout: (key: string) => void;
  readonly setIndex: (key: string, index: number) => void;
  readonly getIndex: (key: string) => number | undefined;
  readonly deleteIndex: (key: string) => void;
}

export interface ActiveAgentEntry {
  readonly threadTs: string;
  readonly channelId: string;
}

export interface RuntimeState {
  readonly registerAgent: (
    threadTs: string,
    channelId: string
  ) => AbortController;
  readonly cancelAgent: (threadTs: string) => boolean;
  readonly unregisterAgent: (threadTs: string) => void;
  readonly isAgentRunning: (threadTs: string) => boolean;
  readonly getActiveAgentCount: () => number;
  readonly getActiveAgentEntries: () => readonly ActiveAgentEntry[];
  readonly abortAllAgents: () => void;
  readonly waitForAllAgents: (timeoutMs: number) => Promise<boolean>;
  readonly reactions: ReactionTracker;
}

const createReactionTracker = (): ReactionTracker => {
  const intervals = new Map<string, TimerId>();
  const timeouts = new Map<string, TimerId>();
  const indices = new Map<string, number>();

  return {
    hasReaction: (key) => intervals.has(key) || timeouts.has(key),
    setInterval: (key, intervalId) => {
      intervals.set(key, intervalId);
    },
    getInterval: (key) => intervals.get(key),
    deleteInterval: (key) => {
      intervals.delete(key);
    },
    setTimeout: (key, timeoutId) => {
      timeouts.set(key, timeoutId);
    },
    getTimeout: (key) => timeouts.get(key),
    deleteTimeout: (key) => {
      timeouts.delete(key);
    },
    setIndex: (key, index) => {
      indices.set(key, index);
    },
    getIndex: (key) => indices.get(key),
    deleteIndex: (key) => {
      indices.delete(key);
    },
  };
};

const DRAIN_POLL_INTERVAL_MS = 500;

export const createRuntimeState = (): RuntimeState => {
  const runningAgents = new Map<
    string,
    { controller: AbortController; channelId: string }
  >();
  const reactions = createReactionTracker();

  const cancelAgent = (threadTs: string): boolean => {
    const entry = runningAgents.get(threadTs);
    if (!entry) {
      return false;
    }

    entry.controller.abort();
    runningAgents.delete(threadTs);
    return true;
  };

  const registerAgent = (
    threadTs: string,
    channelId: string
  ): AbortController => {
    cancelAgent(threadTs);
    const controller = new AbortController();
    runningAgents.set(threadTs, { controller, channelId });
    return controller;
  };

  const unregisterAgent = (threadTs: string): void => {
    runningAgents.delete(threadTs);
  };

  const isAgentRunning = (threadTs: string): boolean =>
    runningAgents.has(threadTs);

  const getActiveAgentCount = (): number => runningAgents.size;

  const getActiveAgentEntries = (): readonly ActiveAgentEntry[] =>
    [...runningAgents.entries()].map(([threadTs, { channelId }]) => ({
      threadTs,
      channelId,
    }));

  const abortAllAgents = (): void => {
    for (const { controller } of runningAgents.values()) {
      controller.abort();
    }
    runningAgents.clear();
  };

  const waitForAllAgents = (timeoutMs: number): Promise<boolean> =>
    new Promise((resolve) => {
      if (runningAgents.size === 0) {
        resolve(true);
        return;
      }

      const deadline = Date.now() + timeoutMs;
      const poll = setInterval(() => {
        if (runningAgents.size === 0) {
          clearInterval(poll);
          resolve(true);
          return;
        }
        if (Date.now() >= deadline) {
          clearInterval(poll);
          resolve(false);
        }
      }, DRAIN_POLL_INTERVAL_MS);
    });

  return {
    registerAgent,
    cancelAgent,
    unregisterAgent,
    isAgentRunning,
    getActiveAgentCount,
    getActiveAgentEntries,
    abortAllAgents,
    waitForAllAgents,
    reactions,
  };
};
