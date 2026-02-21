import { ORPCError } from "@orpc/server";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import z from "zod";
import type { BotManagerRef } from "../context";
import { adminProcedure } from "../index";
import {
  adminQueryModelDistribution,
  adminQueryOverallStats,
  adminQuerySessionsOverTime,
  adminQueryStatusDistribution,
  adminQueryTicketsTouched,
  adminQueryToolUsage,
  buildAdminWhere,
} from "./admin-analytics-queries";
import { getJiraHostForOrg, parseTicketKeys } from "./agent-sessions";
import {
  APP_SETTING_KEYS,
  deleteSetting,
  getSettingEncrypted,
  getSettingPlain,
  setSettingEncrypted,
  setSettingPlain,
} from "./app-settings";

/** Throws if the bot manager was not injected into context */
const requireBotManager = (ref: BotManagerRef | null): BotManagerRef => {
  if (!ref) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Bot manager not available",
    });
  }
  return ref;
};

// AI Provider schema
const aiProviderSchema = z.enum(["openrouter", "openai"]);

export const adminRouter = {
  listOrganizationsWithMembers: adminProcedure.handler(async () => {
    const organizations = await db.query.organization.findMany({
      orderBy: (organization, { desc }) => [desc(organization.createdAt)],
      with: {
        members: {
          orderBy: (member, { asc }) => [asc(member.createdAt)],
          with: {
            user: true,
          },
        },
      },
    });

    const orgIds = organizations.map((o) => o.id);
    const orgSettings =
      orgIds.length > 0
        ? await db.query.orgSetting.findMany({
            where: inArray(schema.orgSetting.organizationId, orgIds),
          })
        : [];
    const settingsMap = new Map(orgSettings.map((s) => [s.organizationId, s]));

    return organizations.map((organization) => ({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      createdAt: organization.createdAt,
      allowCustomAI: settingsMap.get(organization.id)?.allowCustomAI ?? false,
      memberCount: organization.members.length,
      members: organization.members.map((member) => ({
        id: member.id,
        role: member.role,
        createdAt: member.createdAt,
        user: {
          id: member.user.id,
          name: member.user.name,
          email: member.user.email,
          image: member.user.image,
        },
      })),
    }));
  }),

  // Get current Slack app settings (returns whether they're configured, not the values)
  getSlackAppSettings: adminProcedure.handler(async () => {
    const appToken = await getSettingEncrypted(
      APP_SETTING_KEYS.SLACK_APP_TOKEN
    );
    const signingSecret = await getSettingEncrypted(
      APP_SETTING_KEYS.SLACK_SIGNING_SECRET
    );

    return {
      appTokenConfigured: Boolean(appToken),
      signingSecretConfigured: Boolean(signingSecret),
      envAppTokenConfigured: Boolean(env.SLACK_APP_TOKEN),
      envSigningSecretConfigured: Boolean(env.SLACK_SIGNING_SECRET),
    };
  }),

  // Set Slack app settings
  setSlackAppSettings: adminProcedure
    .input(
      z.object({
        appToken: z.string().min(1).optional(),
        signingSecret: z.string().min(1).optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.appToken) {
        await setSettingEncrypted(
          APP_SETTING_KEYS.SLACK_APP_TOKEN,
          input.appToken
        );
      }
      if (input.signingSecret) {
        await setSettingEncrypted(
          APP_SETTING_KEYS.SLACK_SIGNING_SECRET,
          input.signingSecret
        );
      }

      return { success: true };
    }),

  // Delete Slack app settings
  deleteSlackAppSettings: adminProcedure
    .input(
      z.object({
        appToken: z.boolean().optional(),
        signingSecret: z.boolean().optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.appToken) {
        await deleteSetting(APP_SETTING_KEYS.SLACK_APP_TOKEN);
      }
      if (input.signingSecret) {
        await deleteSetting(APP_SETTING_KEYS.SLACK_SIGNING_SECRET);
      }

      return { success: true };
    }),

  // Get AI settings (returns whether configured and current values for non-sensitive fields)
  getAISettings: adminProcedure.handler(async () => {
    const [provider, apiKey, model] = await Promise.all([
      getSettingPlain(APP_SETTING_KEYS.AI_PROVIDER),
      getSettingEncrypted(APP_SETTING_KEYS.AI_API_KEY),
      getSettingPlain(APP_SETTING_KEYS.AI_MODEL),
    ]);

    const envApiKey = env.AI_API_KEY;

    return {
      provider: aiProviderSchema.catch("openrouter").parse(provider),
      apiKeyConfigured: Boolean(apiKey),
      model: model ?? null,
      envProvider: env.AI_PROVIDER,
      envApiKeyConfigured: Boolean(envApiKey),
      envModel: env.AI_MODEL ?? null,
    };
  }),

  // Set AI settings
  setAISettings: adminProcedure
    .input(
      z.object({
        provider: aiProviderSchema.optional(),
        apiKey: z.string().min(1).optional(),
        model: z.string().min(1).optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.provider) {
        await setSettingPlain(APP_SETTING_KEYS.AI_PROVIDER, input.provider);
      }
      if (input.apiKey) {
        await setSettingEncrypted(APP_SETTING_KEYS.AI_API_KEY, input.apiKey);
      }
      if (input.model) {
        await setSettingPlain(APP_SETTING_KEYS.AI_MODEL, input.model);
      }

      return { success: true };
    }),

  // Delete AI settings
  deleteAISettings: adminProcedure
    .input(
      z.object({
        apiKey: z.boolean().optional(),
        model: z.boolean().optional(),
      })
    )
    .handler(async ({ input }) => {
      if (input.apiKey) {
        await deleteSetting(APP_SETTING_KEYS.AI_API_KEY);
      }
      if (input.model) {
        await deleteSetting(APP_SETTING_KEYS.AI_MODEL);
      }

      return { success: true };
    }),

  // ── Per-org custom AI flag ─────────────────────────────────────────────

  setOrgCustomAIFlag: adminProcedure
    .input(
      z.object({
        organizationId: z.string(),
        allowCustomAI: z.boolean(),
      })
    )
    .handler(async ({ input }) => {
      const existing = await db.query.orgSetting.findFirst({
        where: eq(schema.orgSetting.organizationId, input.organizationId),
      });

      const clearAIFields = input.allowCustomAI
        ? {}
        : { aiProvider: null, aiApiKey: null, aiModel: null };

      if (existing) {
        await db
          .update(schema.orgSetting)
          .set({ allowCustomAI: input.allowCustomAI, ...clearAIFields })
          .where(eq(schema.orgSetting.organizationId, input.organizationId));
      } else {
        await db.insert(schema.orgSetting).values({
          organizationId: input.organizationId,
          allowCustomAI: input.allowCustomAI,
        });
      }

      return { success: true };
    }),

  // ── Bot lifecycle ──────────────────────────────────────────────────────

  getBotStatus: adminProcedure.handler(({ context }) => {
    return requireBotManager(context.botManager).getStatus();
  }),

  startBot: adminProcedure.handler(async ({ context }) => {
    const manager = requireBotManager(context.botManager);
    await manager.start();
    return manager.getStatus();
  }),

  stopBot: adminProcedure.handler(({ context }) => {
    const manager = requireBotManager(context.botManager);
    manager.stop().catch(() => undefined);
    return manager.getStatus();
  }),

  restartBot: adminProcedure.handler(({ context }) => {
    const manager = requireBotManager(context.botManager);
    manager.restart().catch(() => undefined);
    return manager.getStatus();
  }),

  // ── Usage (admin) ───────────────────────────────────────────────────

  getUsageSessions: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        limit: z.number().min(1).max(100).default(50),
        offset: z.number().min(0).default(0),
        status: z
          .enum(["running", "completed", "failed", "cancelled"])
          .optional(),
      })
    )
    .handler(async ({ input }) => {
      const conditions = [
        ...(input.organizationId
          ? [eq(schema.agentSession.organizationId, input.organizationId)]
          : []),
        ...(input.status ? [eq(schema.agentSession.status, input.status)] : []),
      ];

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      const [sessions, countResult] = await Promise.all([
        db.query.agentSession.findMany({
          where: whereClause,
          orderBy: [desc(schema.agentSession.startedAt)],
          limit: input.limit,
          offset: input.offset,
          with: {
            organization: true,
          },
        }),
        db
          .select({ count: sql<number>`count(*)` })
          .from(schema.agentSession)
          .where(whereClause),
      ]);

      const total = countResult[0]?.count ?? 0;

      // Collect unique org IDs and batch-query Jira hosts
      const uniqueOrgIds = [...new Set(sessions.map((s) => s.organizationId))];
      const jiraHostEntries = await Promise.all(
        uniqueOrgIds.map(async (orgId) => {
          const host = await getJiraHostForOrg(orgId);
          return [orgId, host] as const;
        })
      );
      const jiraHostMap = new Map(jiraHostEntries);

      return {
        sessions: sessions.map((session) => ({
          id: session.id,
          status: session.status,
          model: session.model,
          provider: session.provider,
          promptTokens: session.promptTokens,
          completionTokens: session.completionTokens,
          totalTokens: session.totalTokens,
          costMicrocents: session.costMicrocents,
          durationMs: session.durationMs,
          stepCount: session.stepCount,
          slackUserEmail: session.slackUserEmail,
          ticketKeys: parseTicketKeys(session.ticketKeys),
          slackChannelId: session.slackChannelId,
          slackThreadTs: session.slackThreadTs,
          toolUsage: session.toolUsage,
          errorMessage: session.errorMessage,
          startedAt: session.startedAt,
          completedAt: session.completedAt,
          organizationId: session.organizationId,
          organizationName: session.organization.name,
          jiraHost:
            session.jiraHost ?? jiraHostMap.get(session.organizationId) ?? null,
          slackTeamId: session.organization.slackTeamId,
        })),
        total,
        limit: input.limit,
        offset: input.offset,
      };
    }),

  getUsageSummary: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const conditions = [
        gte(schema.agentSession.startedAt, sinceDate),
        ...(input.organizationId
          ? [eq(schema.agentSession.organizationId, input.organizationId)]
          : []),
      ];

      const result = await db
        .select({
          totalSessions: sql<number>`count(*)`,
          completedSessions: sql<number>`sum(case when ${schema.agentSession.status} = 'completed' then 1 else 0 end)`,
          failedSessions: sql<number>`sum(case when ${schema.agentSession.status} = 'failed' then 1 else 0 end)`,
          cancelledSessions: sql<number>`sum(case when ${schema.agentSession.status} = 'cancelled' then 1 else 0 end)`,
          totalPromptTokens: sql<number>`coalesce(sum(${schema.agentSession.promptTokens}), 0)`,
          totalCompletionTokens: sql<number>`coalesce(sum(${schema.agentSession.completionTokens}), 0)`,
          totalTokens: sql<number>`coalesce(sum(${schema.agentSession.totalTokens}), 0)`,
          totalCostMicrocents: sql<number>`coalesce(sum(${schema.agentSession.costMicrocents}), 0)`,
          avgDurationMs: sql<number>`coalesce(avg(${schema.agentSession.durationMs}), 0)`,
          totalSteps: sql<number>`coalesce(sum(${schema.agentSession.stepCount}), 0)`,
        })
        .from(schema.agentSession)
        .where(and(...conditions));

      const summary = result[0];

      return {
        totalSessions: summary?.totalSessions ?? 0,
        completedSessions: summary?.completedSessions ?? 0,
        failedSessions: summary?.failedSessions ?? 0,
        cancelledSessions: summary?.cancelledSessions ?? 0,
        totalPromptTokens: summary?.totalPromptTokens ?? 0,
        totalCompletionTokens: summary?.totalCompletionTokens ?? 0,
        totalTokens: summary?.totalTokens ?? 0,
        totalCostMicrocents: summary?.totalCostMicrocents ?? 0,
        avgDurationMs: Math.round(summary?.avgDurationMs ?? 0),
        totalSteps: summary?.totalSteps ?? 0,
        days: input.days,
      };
    }),

  deleteUsageSession: adminProcedure
    .input(
      z.object({
        sessionId: z.string(),
        organizationId: z.string(),
      })
    )
    .handler(async ({ input }) => {
      await db
        .delete(schema.agentSession)
        .where(
          and(
            eq(schema.agentSession.id, input.sessionId),
            eq(schema.agentSession.organizationId, input.organizationId)
          )
        );

      return { success: true };
    }),

  // ── Analytics ──────────────────────────────────────────────────────

  getAnalyticsOverview: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);
      const baseWhere = buildAdminWhere(sinceDate, input.organizationId);

      const [sessionsOverTime, statusDistribution, overallStats, ticketResult] =
        await Promise.all([
          adminQuerySessionsOverTime(baseWhere),
          adminQueryStatusDistribution(baseWhere),
          adminQueryOverallStats(baseWhere),
          adminQueryTicketsTouched(baseWhere),
        ]);

      const total = overallStats?.totalSessions ?? 0;
      const completed = overallStats?.completedSessions ?? 0;
      const totalCost = overallStats?.totalCostMicrocents ?? 0;
      const totalTokens = overallStats?.totalTokens ?? 0;
      const totalSteps = overallStats?.totalSteps ?? 0;

      return {
        sessionsOverTime,
        statusDistribution,
        successRate: total > 0 ? completed / total : 0,
        activeUsers: overallStats?.activeUsers ?? 0,
        ticketsTouched: ticketResult,
        avgCostPerSession: total > 0 ? totalCost / total : 0,
        tokensPerStep: totalSteps > 0 ? totalTokens / totalSteps : 0,
      };
    }),

  getTopUsers: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        days: z.number().min(1).max(365).default(30),
        limit: z.number().min(1).max(50).default(10),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const conditions = [
        gte(schema.agentSession.startedAt, sinceDate),
        sql`${schema.agentSession.slackUserEmail} is not null`,
        ...(input.organizationId
          ? [eq(schema.agentSession.organizationId, input.organizationId)]
          : []),
      ];

      const topUsers = await db
        .select({
          email: schema.agentSession.slackUserEmail,
          sessionCount: sql<number>`count(*)`,
          completedCount: sql<number>`sum(case when ${schema.agentSession.status} = 'completed' then 1 else 0 end)`,
          avgDurationMs: sql<number>`coalesce(avg(${schema.agentSession.durationMs}), 0)`,
        })
        .from(schema.agentSession)
        .where(and(...conditions))
        .groupBy(schema.agentSession.slackUserEmail)
        .orderBy(sql`count(*) desc`)
        .limit(input.limit);

      return {
        topUsers: topUsers.map((u) => ({
          email: u.email ?? "",
          sessionCount: u.sessionCount,
          completedCount: u.completedCount,
          avgDurationMs: Math.round(u.avgDurationMs),
        })),
      };
    }),

  getCostByOrg: adminProcedure
    .input(
      z.object({
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const costByOrg = await db
        .select({
          organizationId: schema.agentSession.organizationId,
          organizationName: schema.organization.name,
          totalCostMicrocents: sql<number>`coalesce(sum(${schema.agentSession.costMicrocents}), 0)`,
          sessionCount: sql<number>`count(*)`,
          totalTokens: sql<number>`coalesce(sum(${schema.agentSession.totalTokens}), 0)`,
        })
        .from(schema.agentSession)
        .innerJoin(
          schema.organization,
          eq(schema.agentSession.organizationId, schema.organization.id)
        )
        .where(gte(schema.agentSession.startedAt, sinceDate))
        .groupBy(schema.agentSession.organizationId, schema.organization.name)
        .orderBy(
          sql`coalesce(sum(${schema.agentSession.costMicrocents}), 0) desc`
        );

      return { costByOrg };
    }),

  getModelAndToolBreakdown: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const conditions = [
        gte(schema.agentSession.startedAt, sinceDate),
        ...(input.organizationId
          ? [eq(schema.agentSession.organizationId, input.organizationId)]
          : []),
      ];

      const [modelDistribution, toolUsage] = await Promise.all([
        adminQueryModelDistribution(conditions),
        adminQueryToolUsage(conditions),
      ]);

      return { modelDistribution, toolUsage };
    }),

  getDurationTrend: adminProcedure
    .input(
      z.object({
        organizationId: z.string().optional(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input }) => {
      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const conditions = [
        gte(schema.agentSession.startedAt, sinceDate),
        ...(input.organizationId
          ? [eq(schema.agentSession.organizationId, input.organizationId)]
          : []),
      ];

      const durationTrend = await db
        .select({
          date: sql<string>`date_trunc('day', ${schema.agentSession.startedAt})::date::text`,
          avgDurationMs: sql<number>`coalesce(avg(${schema.agentSession.durationMs}), 0)`,
          sessionCount: sql<number>`count(*)`,
        })
        .from(schema.agentSession)
        .where(and(...conditions))
        .groupBy(sql`date_trunc('day', ${schema.agentSession.startedAt})`)
        .orderBy(sql`date_trunc('day', ${schema.agentSession.startedAt})`);

      return {
        durationTrend: durationTrend.map((d) => ({
          date: d.date,
          avgDurationMs: Math.round(d.avgDurationMs),
          sessionCount: d.sessionCount,
        })),
      };
    }),
};

// Export helper functions for the bot to use
export const getSlackAppTokenFromDb = (): Promise<string | null> =>
  getSettingEncrypted(APP_SETTING_KEYS.SLACK_APP_TOKEN);

export const getSlackSigningSecretFromDb = (): Promise<string | null> =>
  getSettingEncrypted(APP_SETTING_KEYS.SLACK_SIGNING_SECRET);
