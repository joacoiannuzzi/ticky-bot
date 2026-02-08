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

export interface RuntimeState {
  readonly registerAgent: (threadTs: string) => AbortController;
  readonly cancelAgent: (threadTs: string) => boolean;
  readonly unregisterAgent: (threadTs: string) => void;
  readonly isAgentRunning: (threadTs: string) => boolean;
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

export const createRuntimeState = (): RuntimeState => {
  const runningAgents = new Map<string, AbortController>();
  const reactions = createReactionTracker();

  const cancelAgent = (threadTs: string): boolean => {
    const controller = runningAgents.get(threadTs);
    if (!controller) {
      return false;
    }

    controller.abort();
    runningAgents.delete(threadTs);
    return true;
  };

  const registerAgent = (threadTs: string): AbortController => {
    cancelAgent(threadTs);
    const controller = new AbortController();
    runningAgents.set(threadTs, controller);
    return controller;
  };

  const unregisterAgent = (threadTs: string): void => {
    runningAgents.delete(threadTs);
  };

  const isAgentRunning = (threadTs: string): boolean =>
    runningAgents.has(threadTs);

  return {
    registerAgent,
    cancelAgent,
    unregisterAgent,
    isAgentRunning,
    reactions,
  };
};
