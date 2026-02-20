import { ORPCError } from "@orpc/server";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { decrypt } from "@ticky-bot/shared/crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Result } from "neverthrow";
import z from "zod";

const safeDecrypt = (value: string): string | null =>
  Result.fromThrowable(decrypt, () => undefined)(value).unwrapOr(null);

/**
 * Resolve the Jira host URL for an organization.
 * Checks the encrypted `organizationApiKey` (provider="jira") first,
 * then falls back to the `JIRA_HOST` env variable.
 */
export async function getJiraHostForOrg(
  organizationId: string
): Promise<string | null> {
  const apiKey = await db.query.organizationApiKey.findFirst({
    where: and(
      eq(schema.organizationApiKey.organizationId, organizationId),
      eq(schema.organizationApiKey.provider, "jira")
    ),
  });

  if (apiKey?.host) {
    const host = safeDecrypt(apiKey.host);
    if (host) {
      return host;
    }
  }

  return env.APP_MODE === "standalone" ? (env.JIRA_HOST ?? null) : null;
}

const ticketKeysSchema = z.array(z.string());

const safeJsonParse = (text: string): unknown => {
  const result = z
    .string()
    .transform((s) => JSON.parse(s))
    .safeParse(text);
  return result.success ? result.data : null;
};

/**
 * Parse ticket keys from the DB text column.
 * Handles both JSON arrays (new format) and plain strings (legacy single key).
 */
export function parseTicketKeys(raw: string | null): readonly string[] {
  if (!raw) {
    return [];
  }
  if (raw.startsWith("[")) {
    const parsed = safeJsonParse(raw);
    const result = ticketKeysSchema.safeParse(parsed);
    return result.success ? result.data : [raw];
  }
  // Legacy: plain string with a single ticket key
  return [raw];
}

import { protectedProcedure } from "../index";

const { agentSession, member } = schema;

const verifyOrgMember = async (
  userId: string,
  organizationId: string
): Promise<void> => {
  const memberRecord = await db.query.member.findFirst({
    where: and(
      eq(member.userId, userId),
      eq(member.organizationId, organizationId)
    ),
  });

  if (!memberRecord) {
    throw new ORPCError("FORBIDDEN", {
      message: "You are not a member of this organization",
    });
  }
};

const agentSessionStatusSchema = z.enum([
  "running",
  "completed",
  "failed",
  "cancelled",
]);

export const agentSessionsRouter = {
  getSessions: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        limit: z.number().min(1).max(100).default(20),
        offset: z.number().min(0).default(0),
        status: agentSessionStatusSchema.optional(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      const conditions = [
        eq(agentSession.organizationId, input.organizationId),
        ...(input.status ? [eq(agentSession.status, input.status)] : []),
      ];

      const [sessions, countResult, jiraHost, org] = await Promise.all([
        db.query.agentSession.findMany({
          where: and(...conditions),
          orderBy: [desc(agentSession.startedAt)],
          limit: input.limit,
          offset: input.offset,
        }),
        db
          .select({ count: sql<number>`count(*)` })
          .from(agentSession)
          .where(and(...conditions)),
        getJiraHostForOrg(input.organizationId),
        db.query.organization.findFirst({
          where: eq(schema.organization.id, input.organizationId),
          columns: { slackTeamId: true },
        }),
      ]);

      const total = countResult[0]?.count ?? 0;

      return {
        sessions: sessions.map((session) => ({
          id: session.id,
          status: session.status,
          durationMs: session.durationMs,
          stepCount: session.stepCount,
          slackUserEmail: session.slackUserEmail,
          ticketKeys: parseTicketKeys(session.ticketKeys),
          jiraHost: session.jiraHost ?? jiraHost,
          slackChannelId: session.slackChannelId,
          slackThreadTs: session.slackThreadTs,
          errorMessage: session.errorMessage,
          startedAt: session.startedAt,
          completedAt: session.completedAt,
        })),
        total,
        limit: input.limit,
        offset: input.offset,
        jiraHost,
        slackTeamId: org?.slackTeamId ?? null,
      };
    }),

  getUsageSummary: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const result = await db
        .select({
          totalSessions: sql<number>`count(*)`,
          completedSessions: sql<number>`sum(case when ${agentSession.status} = 'completed' then 1 else 0 end)`,
          failedSessions: sql<number>`sum(case when ${agentSession.status} = 'failed' then 1 else 0 end)`,
          cancelledSessions: sql<number>`sum(case when ${agentSession.status} = 'cancelled' then 1 else 0 end)`,
          avgDurationMs: sql<number>`coalesce(avg(${agentSession.durationMs}), 0)`,
          totalSteps: sql<number>`coalesce(sum(${agentSession.stepCount}), 0)`,
        })
        .from(agentSession)
        .where(
          and(
            eq(agentSession.organizationId, input.organizationId),
            gte(agentSession.startedAt, sinceDate)
          )
        );

      const summary = result[0];

      return {
        totalSessions: summary?.totalSessions ?? 0,
        completedSessions: summary?.completedSessions ?? 0,
        failedSessions: summary?.failedSessions ?? 0,
        cancelledSessions: summary?.cancelledSessions ?? 0,
        avgDurationMs: Math.round(summary?.avgDurationMs ?? 0),
        totalSteps: summary?.totalSteps ?? 0,
        days: input.days,
      };
    }),

  getAnalyticsOverview: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);
      const orgCondition = eq(
        agentSession.organizationId,
        input.organizationId
      );
      const dateCondition = gte(agentSession.startedAt, sinceDate);
      const baseWhere = and(orgCondition, dateCondition);

      const [sessionsOverTime, statusDistribution, overallStats, ticketResult] =
        await Promise.all([
          querySessionsOverTime(baseWhere),
          queryStatusDistribution(baseWhere),
          queryOverallStats(baseWhere),
          queryTicketsTouched(baseWhere),
        ]);

      const total = overallStats?.totalSessions ?? 0;
      const completed = overallStats?.completedSessions ?? 0;

      return {
        sessionsOverTime,
        statusDistribution,
        successRate: total > 0 ? completed / total : 0,
        activeUsers: overallStats?.activeUsers ?? 0,
        ticketsTouched: ticketResult,
      };
    }),

  getTopUsers: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        days: z.number().min(1).max(365).default(30),
        limit: z.number().min(1).max(50).default(10),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const topUsers = await db
        .select({
          email: agentSession.slackUserEmail,
          sessionCount: sql<number>`count(*)`,
          completedCount: sql<number>`sum(case when ${agentSession.status} = 'completed' then 1 else 0 end)`,
          avgDurationMs: sql<number>`coalesce(avg(${agentSession.durationMs}), 0)`,
        })
        .from(agentSession)
        .where(
          and(
            eq(agentSession.organizationId, input.organizationId),
            gte(agentSession.startedAt, sinceDate),
            sql`${agentSession.slackUserEmail} is not null`
          )
        )
        .groupBy(agentSession.slackUserEmail)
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

  getDurationTrend: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        days: z.number().min(1).max(365).default(30),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      const sinceDate = new Date(Date.now() - input.days * 24 * 60 * 60 * 1000);

      const durationTrend = await db
        .select({
          date: sql<string>`date_trunc('day', ${agentSession.startedAt})::date::text`,
          avgDurationMs: sql<number>`coalesce(avg(${agentSession.durationMs}), 0)`,
          sessionCount: sql<number>`count(*)`,
        })
        .from(agentSession)
        .where(
          and(
            eq(agentSession.organizationId, input.organizationId),
            gte(agentSession.startedAt, sinceDate)
          )
        )
        .groupBy(sql`date_trunc('day', ${agentSession.startedAt})`)
        .orderBy(sql`date_trunc('day', ${agentSession.startedAt})`);

      return {
        durationTrend: durationTrend.map((d) => ({
          date: d.date,
          avgDurationMs: Math.round(d.avgDurationMs),
          sessionCount: d.sessionCount,
        })),
      };
    }),
};

// ── Shared query helpers ──────────────────────────────────────────────

const querySessionsOverTime = async (
  baseWhere: ReturnType<typeof and>
): Promise<
  readonly {
    readonly date: string;
    readonly total: number;
    readonly completed: number;
    readonly failed: number;
    readonly cancelled: number;
  }[]
> => {
  const rows = await db
    .select({
      date: sql<string>`date_trunc('day', ${agentSession.startedAt})::date::text`,
      total: sql<number>`count(*)`,
      completed: sql<number>`sum(case when ${agentSession.status} = 'completed' then 1 else 0 end)`,
      failed: sql<number>`sum(case when ${agentSession.status} = 'failed' then 1 else 0 end)`,
      cancelled: sql<number>`sum(case when ${agentSession.status} = 'cancelled' then 1 else 0 end)`,
    })
    .from(agentSession)
    .where(baseWhere)
    .groupBy(sql`date_trunc('day', ${agentSession.startedAt})`)
    .orderBy(sql`date_trunc('day', ${agentSession.startedAt})`);

  return rows;
};

const queryStatusDistribution = async (
  baseWhere: ReturnType<typeof and>
): Promise<readonly { readonly status: string; readonly count: number }[]> => {
  const rows = await db
    .select({
      status: agentSession.status,
      count: sql<number>`count(*)`,
    })
    .from(agentSession)
    .where(baseWhere)
    .groupBy(agentSession.status);

  return rows;
};

const queryOverallStats = async (
  baseWhere: ReturnType<typeof and>
): Promise<{
  readonly totalSessions: number;
  readonly completedSessions: number;
  readonly activeUsers: number;
} | null> => {
  const result = await db
    .select({
      totalSessions: sql<number>`count(*)`,
      completedSessions: sql<number>`sum(case when ${agentSession.status} = 'completed' then 1 else 0 end)`,
      activeUsers: sql<number>`count(distinct ${agentSession.slackUserEmail})`,
    })
    .from(agentSession)
    .where(baseWhere);

  return result[0] ?? null;
};

const queryTicketsTouched = async (
  baseWhere: ReturnType<typeof and>
): Promise<number> => {
  // Count distinct ticket keys from JSON array entries
  const jsonResult = await db
    .select({
      count: sql<number>`count(distinct val)`,
    })
    .from(agentSession)
    .where(and(baseWhere, sql`${agentSession.ticketKeys} like '[%'`))
    .innerJoin(
      sql`lateral jsonb_array_elements_text(${agentSession.ticketKeys}::jsonb) as val`,
      sql`true`
    );

  // Count distinct legacy plain string ticket keys
  const legacyResult = await db
    .select({
      count: sql<number>`count(distinct ${agentSession.ticketKeys})`,
    })
    .from(agentSession)
    .where(
      and(
        baseWhere,
        sql`${agentSession.ticketKeys} is not null`,
        sql`${agentSession.ticketKeys} not like '[%'`
      )
    );

  return (jsonResult[0]?.count ?? 0) + (legacyResult[0]?.count ?? 0);
};
