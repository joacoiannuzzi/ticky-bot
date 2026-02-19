/**
 * TanStack Start Production Server with Bun
 *
 * A high-performance production server for TanStack Start applications that
 * implements intelligent static asset loading with configurable memory management.
 *
 * Features:
 * - Hybrid loading strategy (preload small files, serve large files on-demand)
 * - Configurable file filtering with include/exclude patterns
 * - Memory-efficient response generation
 * - Production-ready caching headers
 *
 * Environment Variables:
 *
 * PORT (number)
 *   - Server port number
 *   - Default: 3000
 *
 * ASSET_PRELOAD_MAX_SIZE (number)
 *   - Maximum file size in bytes to preload into memory
 *   - Files larger than this will be served on-demand from disk
 *   - Default: 3145728 (3MB)
 *   - Example: ASSET_PRELOAD_MAX_SIZE=3145728 (3MB)
 *
 * ASSET_PRELOAD_INCLUDE_PATTERNS (string)
 *   - Comma-separated list of glob patterns for files to include
 *   - If specified, only matching files are eligible for preloading
 *   - Patterns are matched against filenames only, not full paths
 *   - Example: ASSET_PRELOAD_INCLUDE_PATTERNS="*.js,*.css,*.woff2"
 *
 * ASSET_PRELOAD_EXCLUDE_PATTERNS (string)
 *   - Comma-separated list of glob patterns for files to exclude
 *   - Applied after include patterns
 *   - Patterns are matched against filenames only, not full paths
 *   - Default: *.map
 *   - Example: ASSET_PRELOAD_EXCLUDE_PATTERNS="*.map,*.txt"
 *
 * ASSET_PRELOAD_VERBOSE_LOGGING (boolean)
 *   - Enable detailed logging of loaded and skipped files
 *   - Default: false
 *   - Set to "true" to enable verbose output
 *
 * ASSET_PRELOAD_ENABLE_ETAG (boolean)
 *   - Enable ETag generation for preloaded assets
 *   - Default: true
 *   - Set to "false" to disable ETag support
 *
 * ASSET_PRELOAD_ENABLE_GZIP (boolean)
 *   - Enable Gzip compression for eligible assets
 *   - Default: true
 *   - Set to "false" to disable Gzip compression
 *
 * ASSET_PRELOAD_GZIP_MIN_SIZE (number)
 *   - Minimum file size in bytes required for Gzip compression
 *   - Files smaller than this will not be compressed
 *   - Default: 1024 (1KB)
 *
 * ASSET_PRELOAD_GZIP_MIME_TYPES (string)
 *   - Comma-separated list of MIME types eligible for Gzip compression
 *   - Supports partial matching for types ending with "/"
 *   - Default: text/,application/javascript,application/json,application/xml,image/svg+xml
 *
 * Usage:
 *   Bun run server.ts
 */

/* global Bun */

import path from "node:path";
import { pathToFileURL } from "node:url";
import { ResultAsync } from "neverthrow";
import {
  buildPreloadConfig,
  initializeStaticRoutes,
  log,
} from "./server-utils";

// Configuration
const SERVER_PORT = Number(process.env.PORT ?? 3001);
const CLIENT_DIRECTORY = path.resolve(process.cwd(), "dist/client");
const SERVER_ENTRY_POINT = path.resolve(process.cwd(), "dist/server/server.js");
const bun = globalThis.Bun;

// ─── Server Handler Types ────────────────────────────────────────────

interface ServerHandler {
  readonly fetch: (request: Request) => Response | Promise<Response>;
}

interface ServerModule {
  readonly default: ServerHandler;
}

function isServerHandler(value: unknown): value is ServerHandler {
  if (!value || typeof value !== "object") {
    return false;
  }
  const fetchValue = Reflect.get(value, "fetch");
  return typeof fetchValue === "function";
}

function isServerModule(value: unknown): value is ServerModule {
  if (!value || typeof value !== "object") {
    return false;
  }
  const defaultExport = Reflect.get(value, "default");
  return isServerHandler(defaultExport);
}

// ─── Server Initialization ───────────────────────────────────────────

async function loadServerHandler(): Promise<ServerHandler | null> {
  const result = await ResultAsync.fromPromise(
    import(pathToFileURL(SERVER_ENTRY_POINT).href),
    (error) => error
  );

  return result.match(
    (moduleValue: unknown) => {
      if (isServerModule(moduleValue)) {
        return moduleValue.default;
      }
      log.error("Server handler module is missing a default export");
      return null;
    },
    (error: unknown) => {
      log.error(`Failed to load server handler: ${String(error)}`);
      return null;
    }
  );
}

async function initializeServer(): Promise<void> {
  log.header("Starting Production Server");

  // Load TanStack Start server handler
  const handler = await loadServerHandler();
  if (!handler) {
    process.exit(1);
  }
  log.success("TanStack Start application handler initialized");

  // Build preload configuration from environment variables
  const config = buildPreloadConfig();

  // Build static routes with intelligent preloading
  const { routes } = await initializeStaticRoutes(CLIENT_DIRECTORY, config);

  // Create Bun server
  const server = bun.serve({
    port: SERVER_PORT,

    routes: {
      // Serve static assets (preloaded or on-demand)
      ...routes,

      // Fallback to TanStack Start handler for all other routes
      "/*": async (req: Request) => {
        const responseResult = await ResultAsync.fromPromise(
          Promise.resolve(handler.fetch(req)),
          (error) => error
        );

        return responseResult.match(
          (response: Response) => response,
          (error: unknown) => {
            log.error(`Server handler error: ${String(error)}`);
            return new Response("Internal Server Error", { status: 500 });
          }
        );
      },
    },

    // Global error handler
    error(error) {
      log.error(
        `Uncaught server error: ${error instanceof Error ? error.message : String(error)}`
      );
      return new Response("Internal Server Error", { status: 500 });
    },
  });

  log.success(`Server listening on http://localhost:${String(server.port)}`);
}

// Initialize the server
initializeServer().catch((error: unknown) => {
  log.error(`Failed to start server: ${String(error)}`);
  process.exit(1);
});
