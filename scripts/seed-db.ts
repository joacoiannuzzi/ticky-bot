/**
 * Seed script for populating a fresh database with useful dev data.
 *
 * Importing `@ticky-bot/db` auto-runs migrations and creates the standalone
 * org (if APP_MODE=standalone), so this script only needs to insert users,
 * memberships, and sample data on top.
 *
 * Usage:
 *   bun run scripts/seed-db.ts
 *   DATABASE_URL=postgres://... bun run scripts/seed-db.ts
 */

import {
  db,
  STANDALONE_ORG_ID,
  STANDALONE_ORG_NAME,
  STANDALONE_ORG_SLUG,
  schema,
} from "@ticky-bot/db";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";

const ADMIN_EMAIL = "admin@ticky.bot";
const ADMIN_PASSWORD = "admin@ticky.bot";
const ADMIN_USER_ID = "seed-admin-user";
const ADMIN_ACCOUNT_ID = "seed-admin-account";
const ADMIN_MEMBER_ID = "seed-admin-member";

// --- Admin user ---

const existingUser = await db
  .select()
  .from(schema.user)
  .where(eq(schema.user.id, ADMIN_USER_ID))
  .limit(1);

if (existingUser.length > 0) {
  console.log("Seed data already exists, skipping.");
  process.exit(0);
}

const now = new Date();

// Hash using better-auth's own scrypt implementation for compatibility
const hashedPassword = await hashPassword(ADMIN_PASSWORD);

await db.insert(schema.user).values({
  id: ADMIN_USER_ID,
  name: "Admin",
  email: ADMIN_EMAIL,
  emailVerified: true,
  role: "admin",
  createdAt: now,
  updatedAt: now,
});

await db.insert(schema.account).values({
  id: ADMIN_ACCOUNT_ID,
  accountId: ADMIN_EMAIL,
  providerId: "credential",
  userId: ADMIN_USER_ID,
  password: hashedPassword,
  createdAt: now,
  updatedAt: now,
});

// Ensure the default organization exists (auto-created only when APP_MODE=standalone)
await db
  .insert(schema.organization)
  .values({
    id: STANDALONE_ORG_ID,
    name: STANDALONE_ORG_NAME,
    slug: STANDALONE_ORG_SLUG,
    createdAt: now,
  })
  .onConflictDoNothing();

await db.insert(schema.member).values({
  id: ADMIN_MEMBER_ID,
  organizationId: STANDALONE_ORG_ID,
  userId: ADMIN_USER_ID,
  role: "owner",
  createdAt: now,
});

console.log(`Created admin user: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);

// --- Sample agent sessions ---

const sessions = [
  {
    id: "seed-session-completed",
    organizationId: STANDALONE_ORG_ID,
    status: "completed" as const,
    model: "openai/gpt-5.1",
    provider: "openrouter",
    promptTokens: 1250,
    completionTokens: 430,
    totalTokens: 1680,
    costMicrocents: 840,
    durationMs: 12_500,
    stepCount: 4,
    ticketKey: JSON.stringify(["DEMO-1"]),
    startedAt: new Date(now.getTime() - 3_600_000),
    completedAt: new Date(now.getTime() - 3_540_000),
    createdAt: new Date(now.getTime() - 3_600_000),
  },
  {
    id: "seed-session-cancelled",
    organizationId: STANDALONE_ORG_ID,
    status: "cancelled" as const,
    model: "openai/gpt-5.1",
    provider: "openrouter",
    promptTokens: 800,
    completionTokens: 200,
    totalTokens: 1000,
    costMicrocents: 500,
    durationMs: 8000,
    stepCount: 2,
    ticketKey: JSON.stringify(["DEMO-2"]),
    startedAt: new Date(now.getTime() - 7_200_000),
    completedAt: new Date(now.getTime() - 7_100_000),
    createdAt: new Date(now.getTime() - 7_200_000),
  },
];

await db.insert(schema.agentSession).values(sessions);
console.log(`Created ${sessions.length} sample agent sessions`);

// --- Sample org settings ---

await db.insert(schema.orgSetting).values({
  organizationId: STANDALONE_ORG_ID,
  aiProvider: "openrouter",
  aiModel: "openai/gpt-5.1",
  allowCustomAI: false,
  updatedAt: now,
});

console.log("Created sample org settings");

// --- Sample todos ---

await db.insert(schema.todo).values([
  { text: "Review pull request #42", completed: false },
  { text: "Update API documentation", completed: true },
  { text: "Fix flaky integration test", completed: false },
]);

console.log("Created sample todo items");

console.log("\nSeed complete!");
process.exit(0);
