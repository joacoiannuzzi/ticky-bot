import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";
import z from "zod";

dotenv.config({
  path: "../../apps/web/.env",
});

const env = z.object({
  DATABASE_URL: z.string(),
});

const { DATABASE_URL } = env.parse(process.env);

export default defineConfig({
  schema: "./src/schema",
  out: "./src/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: DATABASE_URL,
  },
});
