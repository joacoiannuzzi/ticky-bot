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
import { Result, ResultAsync } from "neverthrow";

// Configuration
const SERVER_PORT = Number(process.env.PORT ?? 3001);
const CLIENT_DIRECTORY = path.resolve(process.cwd(), "dist/client");
const SERVER_ENTRY_POINT = path.resolve(process.cwd(), "dist/server/server.js");
const PATH_SEPARATOR_REGEX = /[/\\]/;
const bun = globalThis.Bun;

// Logging utilities for professional output
const log = {
  info: (message: string) => {
    console.log(`[INFO] ${message}`);
  },
  success: (message: string) => {
    console.log(`[SUCCESS] ${message}`);
  },
  warning: (message: string) => {
    console.log(`[WARNING] ${message}`);
  },
  error: (message: string) => {
    console.log(`[ERROR] ${message}`);
  },
  header: (message: string) => {
    console.log(`\n${message}\n`);
  },
};

// Preloading defaults tuned for production
const DEFAULT_PRELOAD_MAX_BYTES = 3 * 1024 * 1024; // 3MB
const DEFAULT_EXCLUDE_PATTERNS = "*.map";
const DEFAULT_GZIP_MIN_BYTES = 1024; // 1KB
const DEFAULT_GZIP_MIME_TYPES =
  "text/,application/javascript,application/json,application/xml,image/svg+xml";

// Preloading configuration from environment variables
const MAX_PRELOAD_BYTES = Number(
  process.env.ASSET_PRELOAD_MAX_SIZE ?? DEFAULT_PRELOAD_MAX_BYTES
);

// Parse comma-separated include patterns (no defaults)
const INCLUDE_PATTERNS = (process.env.ASSET_PRELOAD_INCLUDE_PATTERNS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((pattern: string) => convertGlobToRegExp(pattern));

// Parse comma-separated exclude patterns (no defaults)
const EXCLUDE_PATTERNS = (
  process.env.ASSET_PRELOAD_EXCLUDE_PATTERNS ?? DEFAULT_EXCLUDE_PATTERNS
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((pattern: string) => convertGlobToRegExp(pattern));

// Verbose logging flag
const VERBOSE = process.env.ASSET_PRELOAD_VERBOSE_LOGGING === "true";

// Optional ETag feature
const ENABLE_ETAG =
  (process.env.ASSET_PRELOAD_ENABLE_ETAG ?? "true") === "true";

// Optional Gzip feature
const ENABLE_GZIP =
  (process.env.ASSET_PRELOAD_ENABLE_GZIP ?? "true") === "true";
const GZIP_MIN_BYTES = Number(
  process.env.ASSET_PRELOAD_GZIP_MIN_SIZE ?? DEFAULT_GZIP_MIN_BYTES
);
const GZIP_TYPES = (
  process.env.ASSET_PRELOAD_GZIP_MIME_TYPES ?? DEFAULT_GZIP_MIME_TYPES
)
  .split(",")
  .map((v) => v.trim())
  .filter(Boolean);

/**
 * Convert a simple glob pattern to a regular expression
 * Supports * wildcard for matching any characters
 */
function convertGlobToRegExp(globPattern: string): RegExp {
  // Escape regex special chars except *, then replace * with .*
  const escapedPattern = globPattern
    .replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${escapedPattern}$`, "i");
}

/**
 * Compute ETag for a given data buffer
 */
function computeEtag(data: Uint8Array): string {
  const hash = bun.hash(data);
  return `W/"${hash.toString(16)}-${data.byteLength.toString()}"`;
}

/**
 * Metadata for preloaded static assets
 */
interface AssetMetadata {
  route: string;
  size: number;
  type: string;
}

/**
 * In-memory asset with ETag and Gzip support
 */
interface InMemoryAsset {
  raw: Uint8Array;
  gz: Uint8Array | undefined;
  etag: string | undefined;
  type: string;
  immutable: boolean;
  size: number;
}

/**
 * Result of static asset preloading process
 */
interface PreloadResult {
  routes: Record<string, (req: Request) => Response | Promise<Response>>;
  loaded: AssetMetadata[];
  skipped: AssetMetadata[];
}

/**
 * Check if a file is eligible for preloading based on configured patterns
 */
function isFileEligibleForPreloading(relativePath: string): boolean {
  const fileName =
    relativePath.split(PATH_SEPARATOR_REGEX).pop() ?? relativePath;

  // If include patterns are specified, file must match at least one
  if (
    INCLUDE_PATTERNS.length > 0 &&
    !INCLUDE_PATTERNS.some((pattern) => pattern.test(fileName))
  ) {
    return false;
  }

  // If exclude patterns are specified, file must not match any
  if (EXCLUDE_PATTERNS.some((pattern) => pattern.test(fileName))) {
    return false;
  }

  return true;
}

/**
 * Check if a MIME type is compressible
 */
function isMimeTypeCompressible(mimeType: string): boolean {
  return GZIP_TYPES.some((type) =>
    type.endsWith("/") ? mimeType.startsWith(type) : mimeType === type
  );
}

/**
 * Conditionally compress data based on size and MIME type
 */
function compressDataIfAppropriate(
  data: Uint8Array,
  mimeType: string
): Uint8Array | undefined {
  if (!ENABLE_GZIP) {
    return undefined;
  }
  if (data.byteLength < GZIP_MIN_BYTES) {
    return undefined;
  }
  if (!isMimeTypeCompressible(mimeType)) {
    return undefined;
  }
  const gzipInput =
    data.buffer instanceof ArrayBuffer ? data.buffer : data.slice().buffer;
  const gzipResult = Result.fromThrowable(
    () => bun.gzipSync(gzipInput),
    () => undefined
  )();
  return gzipResult.isOk() ? gzipResult.value : undefined;
}

function createOnDemandHandler(
  filepath: string,
  mimeType: string
): (req: Request) => Response {
  return () => {
    const fileOnDemand = bun.file(filepath);
    return new Response(fileOnDemand, {
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  };
}

function shouldPreloadFile(relativePath: string, fileSize: number): boolean {
  if (!isFileEligibleForPreloading(relativePath)) {
    return false;
  }
  return fileSize <= MAX_PRELOAD_BYTES;
}

function logVerboseConfig(): void {
  if (!VERBOSE) {
    return;
  }

  console.log(
    `Max preload size: ${(MAX_PRELOAD_BYTES / 1024 / 1024).toFixed(2)} MB`
  );
  if (INCLUDE_PATTERNS.length > 0) {
    console.log(
      `Include patterns: ${process.env.ASSET_PRELOAD_INCLUDE_PATTERNS ?? ""}`
    );
  }
  if (EXCLUDE_PATTERNS.length > 0) {
    console.log(
      `Exclude patterns: ${process.env.ASSET_PRELOAD_EXCLUDE_PATTERNS ?? ""}`
    );
  }
}

function formatFileSize(
  bytes: number,
  gzBytes?: number
): { size: string; gzip: string } {
  const kb = bytes / 1024;
  const sizeStr = kb < 100 ? kb.toFixed(2) : kb.toFixed(1);

  if (gzBytes !== undefined) {
    const gzKb = gzBytes / 1024;
    const gzStr = gzKb < 100 ? gzKb.toFixed(2) : gzKb.toFixed(1);
    return {
      size: sizeStr,
      gzip: gzStr,
    };
  }

  // Rough gzip estimation (typically 30-70% compression) if no actual gzip data
  const gzipKb = kb * 0.35;
  return {
    size: sizeStr,
    gzip: gzipKb < 100 ? gzipKb.toFixed(2) : gzipKb.toFixed(1),
  };
}

function logVerboseOverview(
  loaded: AssetMetadata[],
  skipped: AssetMetadata[]
): void {
  if (!VERBOSE || (loaded.length === 0 && skipped.length === 0)) {
    return;
  }

  const allFiles = [...loaded, ...skipped].toSorted((a, b) =>
    a.route.localeCompare(b.route)
  );

  const maxPathLength = Math.min(
    Math.max(...allFiles.map((f) => f.route.length)),
    60
  );

  if (loaded.length > 0) {
    console.log("\n📁 Preloaded into memory:");
    console.log(
      "Path                                          │    Size │ Gzip Size"
    );
    for (const file of loaded.toSorted((a, b) =>
      a.route.localeCompare(b.route)
    )) {
      const { size, gzip } = formatFileSize(file.size);
      const paddedPath = file.route.padEnd(maxPathLength);
      const sizeStr = `${size.padStart(7)} kB`;
      const gzipStr = `${gzip.padStart(7)} kB`;
      console.log(`${paddedPath} │ ${sizeStr} │  ${gzipStr}`);
    }
  }

  if (skipped.length > 0) {
    console.log("\n💾 Served on-demand:");
    console.log(
      "Path                                          │    Size │ Gzip Size"
    );
    for (const file of skipped.toSorted((a, b) =>
      a.route.localeCompare(b.route)
    )) {
      const { size, gzip } = formatFileSize(file.size);
      const paddedPath = file.route.padEnd(maxPathLength);
      const sizeStr = `${size.padStart(7)} kB`;
      const gzipStr = `${gzip.padStart(7)} kB`;
      console.log(`${paddedPath} │ ${sizeStr} │  ${gzipStr}`);
    }
  }
}

function getDetailReason(isPreloaded: boolean, fileSize: number): string {
  if (isPreloaded) {
    return "preloaded";
  }
  if (fileSize > MAX_PRELOAD_BYTES) {
    return "too large";
  }
  return "filtered";
}

function logVerboseDetails(
  loaded: AssetMetadata[],
  skipped: AssetMetadata[]
): void {
  if (!VERBOSE) {
    return;
  }

  if (loaded.length === 0 && skipped.length === 0) {
    console.log("\n📊 No files found to display");
    return;
  }

  const allFiles = [...loaded, ...skipped].toSorted((a, b) =>
    a.route.localeCompare(b.route)
  );
  console.log("\n📊 Detailed file information:");
  console.log(
    "Status       │ Path                            │ MIME Type                    │ Reason"
  );
  for (const file of allFiles) {
    const isPreloaded = loaded.includes(file);
    const status = isPreloaded ? "MEMORY" : "ON-DEMAND";
    const reason = getDetailReason(isPreloaded, file.size);
    const route =
      file.route.length > 30 ? `${file.route.substring(0, 27)}...` : file.route;
    console.log(
      `${status.padEnd(12)} │ ${route.padEnd(30)} │ ${file.type.padEnd(28)} │ ${reason.padEnd(10)}`
    );
  }
}

function logSummary(
  loaded: AssetMetadata[],
  skipped: AssetMetadata[],
  totalPreloadedBytes: number
): void {
  console.log();
  if (loaded.length > 0) {
    log.success(
      `Preloaded ${String(loaded.length)} files (${(totalPreloadedBytes / 1024 / 1024).toFixed(2)} MB) into memory`
    );
  } else {
    log.info("No files preloaded into memory");
  }

  if (skipped.length > 0) {
    const tooLarge = skipped.filter((f) => f.size > MAX_PRELOAD_BYTES).length;
    const filtered = skipped.length - tooLarge;
    log.info(
      `${String(skipped.length)} files will be served on-demand (${String(tooLarge)} too large, ${String(filtered)} filtered)`
    );
  }
}

interface FileProcessResult {
  route: string;
  handler: (req: Request) => Response | Promise<Response>;
  loadedAsset?: AssetMetadata;
  skippedAsset?: AssetMetadata;
  preloadedBytes?: number;
}

interface AggregatedResults {
  routes: Record<string, (req: Request) => Response | Promise<Response>>;
  loaded: AssetMetadata[];
  skipped: AssetMetadata[];
  totalPreloadedBytes: number;
}

function isFileProcessResult(
  value: FileProcessResult | null
): value is FileProcessResult {
  return value !== null;
}

async function processStaticFile(
  clientDirectory: string,
  relativePath: string
): Promise<FileProcessResult | null> {
  const filepath = path.join(clientDirectory, relativePath);
  const route = `/${relativePath.split(path.sep).join(path.posix.sep)}`;
  const fileResult = await ResultAsync.fromPromise(
    (async () => {
      const file = bun.file(filepath);

      if (!(await file.exists()) || file.size === 0) {
        return null;
      }

      const metadata: AssetMetadata = {
        route,
        size: file.size,
        type: file.type || "application/octet-stream",
      };

      if (shouldPreloadFile(relativePath, file.size)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const gz = compressDataIfAppropriate(bytes, metadata.type);
        const etag = ENABLE_ETAG ? computeEtag(bytes) : undefined;
        const asset: InMemoryAsset = {
          raw: bytes,
          gz,
          etag,
          type: metadata.type,
          immutable: true,
          size: bytes.byteLength,
        };

        return {
          route,
          handler: createResponseHandler(asset),
          loadedAsset: { ...metadata, size: bytes.byteLength },
          preloadedBytes: bytes.byteLength,
        };
      }

      return {
        route,
        handler: createOnDemandHandler(filepath, metadata.type),
        skippedAsset: metadata,
      };
    })(),
    (error) => error
  );

  return fileResult.match(
    (value: FileProcessResult | null) => value,
    (error: unknown) => {
      if (error instanceof Error && error.name !== "EISDIR") {
        log.error(`Failed to load ${filepath}: ${error.message}`);
      }
      return null;
    }
  );
}

/**
 * Create response handler function with ETag and Gzip support
 */
function createResponseHandler(
  asset: InMemoryAsset
): (req: Request) => Response {
  return (req: Request) => {
    const baseHeaders: Record<string, string> = {
      "Content-Type": asset.type,
      "Cache-Control": asset.immutable
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    };

    if (ENABLE_ETAG && asset.etag) {
      const ifNone = req.headers.get("if-none-match");
      if (ifNone && ifNone === asset.etag) {
        return new Response(null, {
          status: 304,
          headers: { ETag: asset.etag },
        });
      }
    }

    const etagHeaders = ENABLE_ETAG && asset.etag ? { ETag: asset.etag } : {};

    if (
      ENABLE_GZIP &&
      asset.gz &&
      req.headers.get("accept-encoding")?.includes("gzip")
    ) {
      const gzipHeaders = {
        "Content-Encoding": "gzip",
        "Content-Length": String(asset.gz.byteLength),
      };
      const gzCopy = new Uint8Array(asset.gz);
      return new Response(gzCopy, {
        status: 200,
        headers: {
          ...baseHeaders,
          ...etagHeaders,
          ...gzipHeaders,
        },
      });
    }

    const lengthHeaders = {
      "Content-Length": String(asset.raw.byteLength),
    };
    const rawCopy = new Uint8Array(asset.raw);
    return new Response(rawCopy, {
      status: 200,
      headers: {
        ...baseHeaders,
        ...etagHeaders,
        ...lengthHeaders,
      },
    });
  };
}

/**
 * Create composite glob pattern from include patterns
 */
function createCompositeGlobPattern() {
  const raw = (process.env.ASSET_PRELOAD_INCLUDE_PATTERNS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length === 0) {
    return new bun.Glob("**/*");
  }
  if (raw.length === 1) {
    const firstPattern = raw[0];
    if (firstPattern) {
      return new bun.Glob(firstPattern);
    }
  }
  return new bun.Glob(`{${raw.join(",")}}`);
}

/**
 * Initialize static routes with intelligent preloading strategy
 * Small files are loaded into memory, large files are served on-demand
 */
async function initializeStaticRoutes(
  clientDirectory: string
): Promise<PreloadResult> {
  log.info(`Loading static assets from ${clientDirectory}...`);
  logVerboseConfig();
  const result = await ResultAsync.fromPromise(
    (async (): Promise<AggregatedResults> => {
      const glob = createCompositeGlobPattern();
      const relativePaths = await Array.fromAsync(
        glob.scan({ cwd: clientDirectory })
      );
      const results = await Promise.all(
        relativePaths.map((relativePath) =>
          processStaticFile(clientDirectory, relativePath)
        )
      );
      const validResults = results.filter(isFileProcessResult);
      const initial: AggregatedResults = {
        routes: {},
        loaded: [],
        skipped: [],
        totalPreloadedBytes: 0,
      };
      return validResults.reduce(
        (acc, result) => ({
          routes: {
            ...acc.routes,
            [result.route]: result.handler,
          },
          loaded: result.loadedAsset
            ? [...acc.loaded, result.loadedAsset]
            : acc.loaded,
          skipped: result.skippedAsset
            ? [...acc.skipped, result.skippedAsset]
            : acc.skipped,
          totalPreloadedBytes:
            acc.totalPreloadedBytes + (result.preloadedBytes ?? 0),
        }),
        initial
      );
    })(),
    (error) => error
  );

  return result.match(
    (aggregated: AggregatedResults) => {
      logVerboseOverview(aggregated.loaded, aggregated.skipped);
      logVerboseDetails(aggregated.loaded, aggregated.skipped);
      logSummary(
        aggregated.loaded,
        aggregated.skipped,
        aggregated.totalPreloadedBytes
      );

      return {
        routes: aggregated.routes,
        loaded: aggregated.loaded,
        skipped: aggregated.skipped,
      };
    },
    (error: unknown) => {
      log.error(
        `Failed to load static files from ${clientDirectory}: ${String(error)}`
      );
      return { routes: {}, loaded: [], skipped: [] };
    }
  );
}

/**
 * Initialize the server
 */
interface ServerHandler {
  fetch: (request: Request) => Response | Promise<Response>;
}

interface ServerModule {
  default: ServerHandler;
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

async function initializeServer() {
  log.header("Starting Production Server");

  // Build static routes with intelligent preloading
  const { routes } = await initializeStaticRoutes(CLIENT_DIRECTORY);

  // Deferred handler — resolves once the TanStack Start handler is loaded
  const { promise: handlerReady, resolve: resolveHandler } =
    Promise.withResolvers<ServerHandler | null>();

  // Start the server immediately so /health is available during init
  const server = bun.serve({
    port: SERVER_PORT,

    routes: {
      // Health check for Docker/orchestrator readiness (always available)
      "/health": () => new Response("OK", { status: 200 }),

      // Serve static assets (preloaded or on-demand)
      ...routes,

      // Fallback to TanStack Start handler for all other routes
      "/*": async (req: Request) => {
        const handler = await handlerReady;
        if (!handler) {
          return new Response("Service unavailable", { status: 503 });
        }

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

  // Load TanStack Start server handler (includes bot initialization)
  const handler = await loadServerHandler();
  resolveHandler(handler);
  if (handler) {
    log.success("TanStack Start application handler initialized");
  } else {
    log.error(
      "Failed to load application handler — server will only serve /health"
    );
  }

  // Graceful shutdown: drain active agent sessions before exiting
  const botModule = await ResultAsync.fromPromise(
    import("@ticky-bot/bot"),
    (error) => error
  );

  const handleShutdown = (signal: string) => {
    log.info(`Received ${signal}, starting graceful shutdown...`);
    const shutdownPromise = botModule.isOk()
      ? botModule.value.botManager.stop()
      : Promise.resolve();

    shutdownPromise
      .then(() => {
        log.success("Graceful shutdown complete");
        process.exit(0);
      })
      .catch((error: unknown) => {
        log.error(`Error during shutdown: ${String(error)}`);
        process.exit(1);
      });
  };

  process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  process.on("SIGINT", () => handleShutdown("SIGINT"));
}

// Initialize the server
initializeServer().catch((error: unknown) => {
  log.error(`Failed to start server: ${String(error)}`);
  process.exit(1);
});
