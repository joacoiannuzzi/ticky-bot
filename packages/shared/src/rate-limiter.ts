import { createTokenStore } from "./rate-limiter.mutable";

const MILLISECONDS_PER_SECOND = 1000;

interface RateLimiterConfig {
  /** Maximum number of tokens available per time window */
  readonly threshold: number;
  /** Time window in seconds before tokens reset */
  readonly ttl: number;
}

interface RateLimiter {
  /** Consume a token. Returns true if allowed, false if rate-limited. */
  readonly consume: (namespace: string) => boolean;
  /** Check if tokens remain without consuming one. */
  readonly hasToken: (namespace: string) => boolean;
  /** Get the number of remaining tokens (0 if exhausted). */
  readonly remaining: (namespace: string) => number;
}

export const createRateLimiter = (config: RateLimiterConfig): RateLimiter => {
  const tokens = createTokenStore();
  const ttlMs = config.ttl * MILLISECONDS_PER_SECOND;

  const getOrInitTokens = (namespace: string): number => {
    const existing = tokens.get(namespace);
    if (existing !== undefined) {
      return existing;
    }
    tokens.set(namespace, config.threshold);
    setTimeout(() => tokens.remove(namespace), ttlMs);
    return config.threshold;
  };

  return {
    consume: (namespace: string): boolean => {
      const current = getOrInitTokens(namespace);
      if (current <= 0) {
        return false;
      }
      tokens.set(namespace, current - 1);
      return true;
    },

    hasToken: (namespace: string): boolean => getOrInitTokens(namespace) > 0,

    remaining: (namespace: string): number =>
      Math.max(0, getOrInitTokens(namespace)),
  };
};
