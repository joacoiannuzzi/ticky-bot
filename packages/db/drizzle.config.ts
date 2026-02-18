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
  DATABASE_URL: z.string().min(1),
});

const { DATABASE_URL } = env.parse(process.env);

export default defineConfig({
  schema: "./src/schema",
  out: "./src/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: DATABASE_URL,
  },
});
