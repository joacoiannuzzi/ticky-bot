import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";
import z from "zod";

// drizzle-kit runs from packages/db, so monorepo root is ../..
const MONOREPO_ROOT = path.resolve(process.cwd(), "../..");

dotenv.config({
  path: path.join(MONOREPO_ROOT, ".env"),
});

const env = z.object({
  DATABASE_URL: z.string().default("local.db"),
});

const { DATABASE_URL } = env.parse(process.env);

// Resolve relative SQLite paths to the monorepo root
function resolveDatabaseUrl(url: string): string {
  if (url.startsWith("file:")) {
    const dbPath = url.slice(5); // Remove "file:" prefix
    if (!path.isAbsolute(dbPath)) {
      return `file:${path.join(MONOREPO_ROOT, dbPath)}`;
    }
  }
  // Bare filename without file: prefix — treat as relative SQLite path
  if (!(url.includes("://") || url.startsWith("file:"))) {
    return `file:${path.join(MONOREPO_ROOT, url)}`;
  }
  return url;
}

export default defineConfig({
  schema: "./src/schema",
  out: "./src/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: resolveDatabaseUrl(DATABASE_URL),
  },
});
