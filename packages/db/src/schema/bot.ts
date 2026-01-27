import { relations, sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { organization } from "./auth";

export const orgSetting = sqliteTable("org_setting", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  allowedOrgs: text("allowed_orgs"),
  allowedRepos: text("allowed_repos"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
});

export const agentCancellation = sqliteTable(
  "agent_cancellation",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    threadTs: text("thread_ts").notNull(),
    channelId: text("channel_id").notNull(),
    cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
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
