import { Database } from "bun:sqlite";
import { env } from "@ticky-bot/env/server";
import { drizzle } from "drizzle-orm/bun-sqlite";

import * as schema from "./schema";

export * as schema from "./schema";

// Remove "file:" prefix if present for Bun SQLite
const dbPath = env.DATABASE_URL.replace(/^file:/, "");
const client = new Database(dbPath);

export const db = drizzle({ client, schema });
export type DatabaseClient = typeof db;
