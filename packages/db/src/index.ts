import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "@ticky-bot/env/server";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

import * as schema from "./schema";

export * as schema from "./schema";

// Remove "file:" prefix if present for Bun SQLite
const dbPath = env.DATABASE_URL.replace(/^file:/, "");
const client = new Database(dbPath, { create: true });

export const db = drizzle({ client, schema });
export type DatabaseClient = typeof db;

// Resolve migrations folder. In dev, migrations sit next to this source file
// (packages/db/src/migrations). In production, Nitro bundles this code into
// .output/server/_ssr/ while migrations live at .output/server/migrations/,
// so we check the parent directory as a fallback.
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = [
  path.join(currentDir, "migrations"),
  path.join(currentDir, "..", "migrations"),
].find((dir) => existsSync(path.join(dir, "meta", "_journal.json")));

if (!migrationsFolder) {
  console.error(
    `Could not find migrations folder. Searched:\n  - ${path.join(currentDir, "migrations")}\n  - ${path.join(currentDir, "..", "migrations")}`
  );
  process.exit(1);
}

migrate(db, { migrationsFolder });
