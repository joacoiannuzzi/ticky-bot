import { Database } from "bun:sqlite";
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

// Run pending migrations on startup (import.meta.url works in both Bun and Vite SSR)
const currentDir = path.dirname(fileURLToPath(import.meta.url));
migrate(db, { migrationsFolder: path.join(currentDir, "migrations") });
