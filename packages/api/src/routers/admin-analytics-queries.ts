import { db, schema } from "@ticky-bot/db";
import { and, eq, gte, sql } from "drizzle-orm";

export const buildAdminWhere = (
  sinceDate: Date,
  organizationId?: string
): ReturnType<typeof and> =>
  and(
    gte(schema.agentSession.startedAt, sinceDate),
    ...(organizationId
      ? [eq(schema.agentSession.organizationId, organizationId)]
      : [])
  );

export const adminQuerySessionsOverTime = async (
  baseWhere: ReturnType<typeof and>
): Promise<
  readonly {
    readonly date: string;
    readonly total: number;
    readonly completed: number;
    readonly failed: number;
    readonly cancelled: number;
  }[]
> =>
  db
    .select({
      date: sql<string>`date_trunc('day', ${schema.agentSession.startedAt})::date::text`,
      total: sql<number>`count(*)`,
      completed: sql<number>`sum(case when ${schema.agentSession.status} = 'completed' then 1 else 0 end)`,
      failed: sql<number>`sum(case when ${schema.agentSession.status} = 'failed' then 1 else 0 end)`,
      cancelled: sql<number>`sum(case when ${schema.agentSession.status} = 'cancelled' then 1 else 0 end)`,
    })
    .from(schema.agentSession)
    .where(baseWhere)
    .groupBy(sql`date_trunc('day', ${schema.agentSession.startedAt})`)
    .orderBy(sql`date_trunc('day', ${schema.agentSession.startedAt})`);

export const adminQueryStatusDistribution = async (
  baseWhere: ReturnType<typeof and>
): Promise<readonly { readonly status: string; readonly count: number }[]> =>
  db
    .select({
      status: schema.agentSession.status,
      count: sql<number>`count(*)`,
    })
    .from(schema.agentSession)
    .where(baseWhere)
    .groupBy(schema.agentSession.status);

export const adminQueryOverallStats = async (
  baseWhere: ReturnType<typeof and>
): Promise<{
  readonly totalSessions: number;
  readonly completedSessions: number;
  readonly activeUsers: number;
  readonly totalCostMicrocents: number;
  readonly totalTokens: number;
  readonly totalSteps: number;
} | null> => {
  const result = await db
    .select({
      totalSessions: sql<number>`count(*)`,
      completedSessions: sql<number>`sum(case when ${schema.agentSession.status} = 'completed' then 1 else 0 end)`,
      activeUsers: sql<number>`count(distinct ${schema.agentSession.slackUserEmail})`,
      totalCostMicrocents: sql<number>`coalesce(sum(${schema.agentSession.costMicrocents}), 0)`,
      totalTokens: sql<number>`coalesce(sum(${schema.agentSession.totalTokens}), 0)`,
      totalSteps: sql<number>`coalesce(sum(${schema.agentSession.stepCount}), 0)`,
    })
    .from(schema.agentSession)
    .where(baseWhere);

  return result[0] ?? null;
};

export const adminQueryTicketsTouched = async (
  baseWhere: ReturnType<typeof and>
): Promise<number> => {
  const jsonResult = await db
    .select({
      count: sql<number>`count(distinct val)`,
    })
    .from(schema.agentSession)
    .where(and(baseWhere, sql`${schema.agentSession.ticketKeys} like '[%'`))
    .innerJoin(
      sql`lateral jsonb_array_elements_text(${schema.agentSession.ticketKeys}::jsonb) as val`,
      sql`true`
    );

  const legacyResult = await db
    .select({
      count: sql<number>`count(distinct ${schema.agentSession.ticketKeys})`,
    })
    .from(schema.agentSession)
    .where(
      and(
        baseWhere,
        sql`${schema.agentSession.ticketKeys} is not null`,
        sql`${schema.agentSession.ticketKeys} not like '[%'`
      )
    );

  return (jsonResult[0]?.count ?? 0) + (legacyResult[0]?.count ?? 0);
};

export const adminQueryModelDistribution = async (
  conditions: readonly ReturnType<typeof eq>[]
): Promise<
  readonly {
    readonly model: string;
    readonly count: number;
    readonly totalTokens: number;
    readonly totalCostMicrocents: number;
  }[]
> =>
  db
    .select({
      model: sql<string>`coalesce(${schema.agentSession.model}, 'unknown')`,
      count: sql<number>`count(*)`,
      totalTokens: sql<number>`coalesce(sum(${schema.agentSession.totalTokens}), 0)`,
      totalCostMicrocents: sql<number>`coalesce(sum(${schema.agentSession.costMicrocents}), 0)`,
    })
    .from(schema.agentSession)
    .where(and(...conditions))
    .groupBy(schema.agentSession.model)
    .orderBy(sql`count(*) desc`);

export const adminQueryToolUsage = async (
  conditions: readonly ReturnType<typeof eq>[]
): Promise<
  readonly {
    readonly tool: string;
    readonly totalCalls: number;
    readonly successfulCalls: number;
    readonly failedCalls: number;
    readonly avgTimeMs: number;
  }[]
> =>
  db
    .select({
      tool: sql<string>`key`,
      totalCalls: sql<number>`coalesce(sum((value->>'total')::int), 0)`,
      successfulCalls: sql<number>`coalesce(sum((value->>'successful')::int), 0)`,
      failedCalls: sql<number>`coalesce(sum((value->>'failed')::int), 0)`,
      avgTimeMs: sql<number>`coalesce(avg((value->>'totalTime')::numeric), 0)`,
    })
    .from(schema.agentSession)
    .innerJoin(
      sql`lateral jsonb_each(${schema.agentSession.toolUsage}::jsonb) as t(key, value)`,
      sql`true`
    )
    .where(
      and(
        ...conditions,
        sql`${schema.agentSession.toolUsage} is not null`,
        sql`${schema.agentSession.toolUsage} like '{%'`
      )
    )
    .groupBy(sql`key`)
    .orderBy(sql`coalesce(sum((value->>'total')::int), 0) desc`);
