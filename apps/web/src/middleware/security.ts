import { createMiddleware } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { createRateLimiter } from "@ticky-bot/shared/rate-limiter";
import { match, P } from "ts-pattern";

/**
 * Security headers applied to API responses.
 * Page responses get these via Nitro routeRules in vite.config.ts.
 */
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-XSS-Protection": "0",
};

/** General API routes — relaxed limit for normal usage */
const apiLimiter = createRateLimiter({ threshold: 100, ttl: 60 });

/** Catch-all for pages, static assets, etc. */
const generalLimiter = createRateLimiter({ threshold: 200, ttl: 60 });

/**
 * Select rate limiter by route. Auth routes are excluded because
 * better-auth provides its own built-in rate limiting in production.
 */
const selectLimiter = (pathname: string) =>
  match(pathname)
    .with(P.string.startsWith("/api/auth"), () => undefined)
    .with(P.string.startsWith("/api/rpc"), () => apiLimiter)
    .otherwise(() => generalLimiter);

/**
 * Extract client IP from request headers (proxy-aware).
 * Falls back to "unknown" for direct connections.
 */
const getClientIP = (request: Request): string => {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
};

const RATE_LIMITED_RESPONSE = new Response("Too Many Requests", {
  status: 429,
  headers: { "Retry-After": "60" },
});

/**
 * Check rate limit for a request. Returns true if rate-limited, false otherwise.
 * Auth routes return false (handled by better-auth's built-in limiter).
 */
const checkRateLimit = (request: Request): boolean => {
  const ip = getClientIP(request);
  const { pathname } = new URL(request.url);
  const limiter = selectLimiter(pathname);

  if (!limiter) {
    return false;
  }

  return !limiter.consume(ip);
};

/**
 * Rate-limiting middleware for server functions.
 *
 * @example
 * ```ts
 * const myFn = createServerFn({ method: "GET" })
 *   .middleware([securityMiddleware])
 *   .handler(({ context }) => { ... });
 * ```
 */
export const securityMiddleware = createMiddleware().server(
  ({ next, request }) => {
    const isRateLimited = checkRateLimit(request);
    if (isRateLimited) {
      throw RATE_LIMITED_RESPONSE.clone();
    }

    setResponseHeaders(new Headers({ ...SECURITY_HEADERS }));
    return next();
  }
);
