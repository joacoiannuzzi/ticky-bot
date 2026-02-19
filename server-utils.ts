/**
 * TanStack Start Production Server - Utility Functions
 *
 * Extracted helpers for the Bun static file server: logging, pattern conversion,
 * ETag/Gzip, file filtering, asset types, size formatting, and response handlers.
 */

import path from "node:path";
import { Result, ResultAsync } from "neverthrow";

const bun = globalThis.Bun;

const DEFAULT_PRELOAD_MAX_BYTES = 3 * 1024 * 1024; // 3MB
const DEFAULT_EXCLUDE_PATTERNS = "*.map";
const DEFAULT_GZIP_MIN_BYTES = 1024; // 1KB
const DEFAULT_GZIP_MIME_TYPES =
  "text/,application/javascript,application/json,application/xml,image/svg+xml";

const log = {
  info: (message: string): void => console.log(`[INFO] ${message}`),
  success: (message: string): void => console.log(`[SUCCESS] ${message}`),
  warning: (message: string): void => console.log(`[WARNING] ${message}`),
  error: (message: string): void => console.log(`[ERROR] ${message}`),
  header: (message: string): void => console.log(`\n${message}\n`),
};

interface PreloadConfig {
  readonly maxPreloadBytes: number;
  readonly includePatterns: readonly RegExp[];
  readonly excludePatterns: readonly RegExp[];
  readonly verbose: boolean;
  readonly enableEtag: boolean;
  readonly enableGzip: boolean;
  readonly gzipMinBytes: number;
  readonly gzipTypes: readonly string[];
}

/** Convert a simple glob pattern to a regular expression (supports * wildcard) */
function convertGlobToRegExp(globPattern: string): RegExp {
  const escapedPattern = globPattern
    .replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${escapedPattern}$`, "i");
}

function parsePatterns(raw: string): readonly RegExp[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pattern: string) => convertGlobToRegExp(pattern));
}

function buildPreloadConfig(): PreloadConfig {
  return {
    maxPreloadBytes: Number(
      process.env.ASSET_PRELOAD_MAX_SIZE ?? DEFAULT_PRELOAD_MAX_BYTES
    ),
    includePatterns: parsePatterns(
      process.env.ASSET_PRELOAD_INCLUDE_PATTERNS ?? ""
    ),
    excludePatterns: parsePatterns(
      process.env.ASSET_PRELOAD_EXCLUDE_PATTERNS ?? DEFAULT_EXCLUDE_PATTERNS
    ),
    verbose: process.env.ASSET_PRELOAD_VERBOSE_LOGGING === "true",
    enableEtag: (process.env.ASSET_PRELOAD_ENABLE_ETAG ?? "true") === "true",
    enableGzip: (process.env.ASSET_PRELOAD_ENABLE_GZIP ?? "true") === "true",
    gzipMinBytes: Number(
      process.env.ASSET_PRELOAD_GZIP_MIN_SIZE ?? DEFAULT_GZIP_MIN_BYTES
    ),
    gzipTypes: (
      process.env.ASSET_PRELOAD_GZIP_MIME_TYPES ?? DEFAULT_GZIP_MIME_TYPES
    )
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  };
}

interface AssetMetadata {
  readonly route: string;
  readonly size: number;
  readonly type: string;
}

interface InMemoryAsset {
  readonly raw: Uint8Array;
  readonly gz: Uint8Array | undefined;
  readonly etag: string | undefined;
  readonly type: string;
  readonly immutable: boolean;
  readonly size: number;
}

interface PreloadResult {
  readonly routes: Record<
    string,
    (req: Request) => Response | Promise<Response>
  >;
  readonly loaded: readonly AssetMetadata[];
  readonly skipped: readonly AssetMetadata[];
}

interface FileProcessResult {
  readonly route: string;
  readonly handler: (req: Request) => Response | Promise<Response>;
  readonly loadedAsset?: AssetMetadata;
  readonly skippedAsset?: AssetMetadata;
  readonly preloadedBytes?: number;
}

interface AggregatedResults {
  readonly routes: Record<
    string,
    (req: Request) => Response | Promise<Response>
  >;
  readonly loaded: readonly AssetMetadata[];
  readonly skipped: readonly AssetMetadata[];
  readonly totalPreloadedBytes: number;
}

function computeEtag(data: Uint8Array): string {
  const hash = bun.hash(data);
  return `W/"${hash.toString(16)}-${data.byteLength.toString()}"`;
}

function isMimeTypeCompressible(
  mimeType: string,
  config: PreloadConfig
): boolean {
  return config.gzipTypes.some((type) =>
    type.endsWith("/") ? mimeType.startsWith(type) : mimeType === type
  );
}

function compressDataIfAppropriate(
  data: Uint8Array,
  mimeType: string,
  config: PreloadConfig
): Uint8Array | undefined {
  if (!config.enableGzip) {
    return undefined;
  }
  if (data.byteLength < config.gzipMinBytes) {
    return undefined;
  }
  if (!isMimeTypeCompressible(mimeType, config)) {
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

const PATH_SEPARATOR_REGEX = /[/\\]/;

function isFileEligibleForPreloading(
  relativePath: string,
  config: PreloadConfig
): boolean {
  const fileName =
    relativePath.split(PATH_SEPARATOR_REGEX).pop() ?? relativePath;

  if (
    config.includePatterns.length > 0 &&
    !config.includePatterns.some((pattern) => pattern.test(fileName))
  ) {
    return false;
  }

  if (config.excludePatterns.some((pattern) => pattern.test(fileName))) {
    return false;
  }

  return true;
}

function shouldPreloadFile(
  relativePath: string,
  fileSize: number,
  config: PreloadConfig
): boolean {
  if (!isFileEligibleForPreloading(relativePath, config)) {
    return false;
  }
  return fileSize <= config.maxPreloadBytes;
}

function formatFileSize(
  bytes: number,
  gzBytes?: number
): { readonly size: string; readonly gzip: string } {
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

  const gzipKb = kb * 0.35;
  return {
    size: sizeStr,
    gzip: gzipKb < 100 ? gzipKb.toFixed(2) : gzipKb.toFixed(1),
  };
}

function logVerboseConfig(config: PreloadConfig): void {
  if (!config.verbose) {
    return;
  }
  console.log(
    `Max preload size: ${(config.maxPreloadBytes / 1024 / 1024).toFixed(2)} MB`
  );
  if (config.includePatterns.length > 0) {
    console.log(
      `Include patterns: ${process.env.ASSET_PRELOAD_INCLUDE_PATTERNS ?? ""}`
    );
  }
  if (config.excludePatterns.length > 0) {
    console.log(
      `Exclude patterns: ${process.env.ASSET_PRELOAD_EXCLUDE_PATTERNS ?? ""}`
    );
  }
}

function logFileTable(
  label: string,
  files: readonly AssetMetadata[],
  maxPathLength: number
): void {
  if (files.length === 0) {
    return;
  }
  console.log(`\n${label}`);
  console.log(
    "Path                                          │    Size │ Gzip Size"
  );
  for (const file of [...files].toSorted((a, b) =>
    a.route.localeCompare(b.route)
  )) {
    const { size, gzip } = formatFileSize(file.size);
    const paddedPath = file.route.padEnd(maxPathLength);
    console.log(
      `${paddedPath} │ ${size.padStart(7)} kB │  ${gzip.padStart(7)} kB`
    );
  }
}

function logVerboseOverview(
  loaded: readonly AssetMetadata[],
  skipped: readonly AssetMetadata[],
  config: PreloadConfig
): void {
  if (!config.verbose || (loaded.length === 0 && skipped.length === 0)) {
    return;
  }
  const allFiles = [...loaded, ...skipped];
  const maxPathLength = Math.min(
    Math.max(...allFiles.map((f) => f.route.length)),
    60
  );
  logFileTable("📁 Preloaded into memory:", loaded, maxPathLength);
  logFileTable("💾 Served on-demand:", skipped, maxPathLength);
}

function getDetailReason(
  isPreloaded: boolean,
  fileSize: number,
  config: PreloadConfig
): string {
  if (isPreloaded) {
    return "preloaded";
  }
  if (fileSize > config.maxPreloadBytes) {
    return "too large";
  }
  return "filtered";
}

function logVerboseDetails(
  loaded: readonly AssetMetadata[],
  skipped: readonly AssetMetadata[],
  config: PreloadConfig
): void {
  if (!config.verbose) {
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
    const reason = getDetailReason(isPreloaded, file.size, config);
    const route =
      file.route.length > 30 ? `${file.route.substring(0, 27)}...` : file.route;
    console.log(
      `${status.padEnd(12)} │ ${route.padEnd(30)} │ ${file.type.padEnd(28)} │ ${reason.padEnd(10)}`
    );
  }
}

function logSummary(
  loaded: readonly AssetMetadata[],
  skipped: readonly AssetMetadata[],
  totalPreloadedBytes: number,
  config: PreloadConfig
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
    const tooLarge = skipped.filter(
      (f) => f.size > config.maxPreloadBytes
    ).length;
    const filtered = skipped.length - tooLarge;
    log.info(
      `${String(skipped.length)} files will be served on-demand (${String(tooLarge)} too large, ${String(filtered)} filtered)`
    );
  }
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

function createResponseHandler(
  asset: InMemoryAsset,
  config: PreloadConfig
): (req: Request) => Response {
  return (req: Request) => {
    const baseHeaders: Record<string, string> = {
      "Content-Type": asset.type,
      "Cache-Control": asset.immutable
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    };

    if (config.enableEtag && asset.etag) {
      const ifNone = req.headers.get("if-none-match");
      if (ifNone && ifNone === asset.etag) {
        return new Response(null, {
          status: 304,
          headers: { ETag: asset.etag },
        });
      }
    }

    const etagHeaders =
      config.enableEtag && asset.etag ? { ETag: asset.etag } : {};

    if (
      config.enableGzip &&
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

function isFileProcessResult(
  value: FileProcessResult | null
): value is FileProcessResult {
  return value !== null;
}

async function processStaticFile(
  clientDirectory: string,
  relativePath: string,
  config: PreloadConfig
): Promise<FileProcessResult | null> {
  const filepath = path.join(clientDirectory, relativePath);
  const route = `/${relativePath.split(path.sep).join(path.posix.sep)}`;
  const fileResult = await ResultAsync.fromPromise(
    (async (): Promise<FileProcessResult | null> => {
      const file = bun.file(filepath);

      if (!(await file.exists()) || file.size === 0) {
        return null;
      }

      const metadata: AssetMetadata = {
        route,
        size: file.size,
        type: file.type || "application/octet-stream",
      };

      if (shouldPreloadFile(relativePath, file.size, config)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const gz = compressDataIfAppropriate(bytes, metadata.type, config);
        const etag = config.enableEtag ? computeEtag(bytes) : undefined;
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
          handler: createResponseHandler(asset, config),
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

function createCompositeGlobPattern(): InstanceType<typeof bun.Glob> {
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

async function initializeStaticRoutes(
  clientDirectory: string,
  config: PreloadConfig
): Promise<PreloadResult> {
  log.info(`Loading static assets from ${clientDirectory}...`);
  logVerboseConfig(config);
  const result = await ResultAsync.fromPromise(
    (async (): Promise<AggregatedResults> => {
      const glob = createCompositeGlobPattern();
      const relativePaths = await Array.fromAsync(
        glob.scan({ cwd: clientDirectory })
      );
      const results = await Promise.all(
        relativePaths.map((relativePath) =>
          processStaticFile(clientDirectory, relativePath, config)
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
      logVerboseOverview(aggregated.loaded, aggregated.skipped, config);
      logVerboseDetails(aggregated.loaded, aggregated.skipped, config);
      logSummary(
        aggregated.loaded,
        aggregated.skipped,
        aggregated.totalPreloadedBytes,
        config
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

export { log, buildPreloadConfig, initializeStaticRoutes };

export type { PreloadConfig, PreloadResult };
