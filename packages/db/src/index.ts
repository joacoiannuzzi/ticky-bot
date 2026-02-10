import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "@ticky-bot/env/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

import * as schema from "./schema";

export * as schema from "./schema";

// Well-known standalone organization constants
export const STANDALONE_ORG_ID = "standalone-default-org";
export const STANDALONE_ORG_SLUG = "default";
export const STANDALONE_ORG_NAME = "Default Organization";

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

// In standalone mode, ensure the default organization exists
if (env.APP_MODE === "standalone") {
  const existing = db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.id, STANDALONE_ORG_ID))
    .get();

  if (!existing) {
    db.insert(schema.organization)
      .values({
        id: STANDALONE_ORG_ID,
        name: STANDALONE_ORG_NAME,
        slug: STANDALONE_ORG_SLUG,
        createdAt: new Date(),
      })
      .run();
    console.log(
      `✅ Created standalone organization "${STANDALONE_ORG_NAME}" (${STANDALONE_ORG_SLUG})`
    );
  }
}
