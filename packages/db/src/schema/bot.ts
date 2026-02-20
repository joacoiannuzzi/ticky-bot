import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./auth";

export const orgSetting = pgTable("org_setting", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  allowedOrgs: text("allowed_orgs"),
  allowedRepos: text("allowed_repos"),
  aiProvider: text("ai_provider"), // "openrouter" | "openai"
  aiApiKey: text("ai_api_key"), // Encrypted at application level
  aiModel: text("ai_model"),
  allowCustomAI: boolean("allow_custom_ai").default(false).notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const agentCancellation = pgTable(
  "agent_cancellation",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    threadTs: text("thread_ts").notNull(),
    channelId: text("channel_id").notNull(),
    cancelledAt: timestamp("cancelled_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.threadTs, table.channelId],
    }),
    index("agent_cancellation_org_idx").on(table.organizationId),
  ]
);

export const orgSettingRelations = relations(orgSetting, ({ one }) => ({
  organization: one(organization, {
    fields: [orgSetting.organizationId],
    references: [organization.id],
  }),
}));

export const agentCancellationRelations = relations(
  agentCancellation,
  ({ one }) => ({
    organization: one(organization, {
      fields: [agentCancellation.organizationId],
      references: [organization.id],
    }),
  })
);

export const organizationApiKey = pgTable(
  "organization_api_key",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // "jira" | "github" | "slack"
    // Provider-specific fields (all encrypted at application level)
    apiKey: text("api_key"), // GitHub PAT, Slack bot token, Jira API token
    email: text("email"), // User email (encrypted) - Jira, GitHub
    host: text("host"), // Jira host URL (encrypted)
    // Provider-specific metadata (encrypted JSON)
    // GitHub: { login, userId }
    // Slack: { teamId, teamName, botUserId }
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("organization_api_key_org_provider_uidx").on(
      table.organizationId,
      table.provider
    ),
    index("organization_api_key_org_idx").on(table.organizationId),
  ]
);

export const organizationApiKeyRelations = relations(
  organizationApiKey,
  ({ one }) => ({
    organization: one(organization, {
      fields: [organizationApiKey.organizationId],
      references: [organization.id],
    }),
  })
);

// AI agent session tracking
// Records every AI agent invocation with usage metrics
export const agentSession = pgTable(
  "agent_session",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    status: text("status").notNull(), // "running" | "completed" | "failed" | "cancelled"
    model: text("model"), // e.g. "openai/gpt-5.2"
    provider: text("provider"), // "openrouter" | "openai"

    // Token usage
    promptTokens: integer("prompt_tokens").default(0).notNull(),
    completionTokens: integer("completion_tokens").default(0).notNull(),
    totalTokens: integer("total_tokens").default(0).notNull(),

    // Cost (in microcents for precision, 1 cent = 10_000 microcents)
    costMicrocents: integer("cost_microcents").default(0).notNull(),

    // Timing
    durationMs: integer("duration_ms"),
    stepCount: integer("step_count").default(0).notNull(),

    // Context
    slackChannelId: text("slack_channel_id"),
    slackThreadTs: text("slack_thread_ts"),
    slackUserId: text("slack_user_id"),
    slackUserEmail: text("slack_user_email"),
    ticketKeys: text("ticket_key"), // JSON array of ticket keys e.g. '["BACK-28","FRONT-10"]'
    jiraHost: text("jira_host"), // Jira instance URL for ticket links
    toolUsage: text("tool_usage"), // JSON of ToolUsageStats

    // Error info
    errorMessage: text("error_message"),

    // Timestamps
    startedAt: timestamp("started_at", {
      mode: "date",
      withTimezone: true,
    }).notNull(),
    completedAt: timestamp("completed_at", {
      mode: "date",
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("agent_session_org_idx").on(table.organizationId),
    index("agent_session_org_started_idx").on(
      table.organizationId,
      table.startedAt
    ),
  ]
);

export const agentSessionRelations = relations(agentSession, ({ one }) => ({
  organization: one(organization, {
    fields: [agentSession.organizationId],
    references: [organization.id],
  }),
}));

// Global app settings (admin-only)
// Stores encrypted values for sensitive configuration
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value"), // Encrypted for secrets
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
