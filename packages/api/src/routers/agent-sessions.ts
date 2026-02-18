import { ORPCError } from "@orpc/server";
import { db, schema } from "@ticky-bot/db";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import z from "zod";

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
function parseTicketKeys(raw: string | null): readonly string[] {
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

      const [sessions, countResult] = await Promise.all([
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
      ]);

      const total = countResult[0]?.count ?? 0;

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
          slackChannelId: session.slackChannelId,
          slackThreadTs: session.slackThreadTs,
          slackUserId: session.slackUserId,
          slackUserEmail: session.slackUserEmail,
          ticketKeys: parseTicketKeys(session.ticketKeys),
          toolUsage: session.toolUsage,
          errorMessage: session.errorMessage,
          startedAt: session.startedAt,
          completedAt: session.completedAt,
        })),
        total,
        limit: input.limit,
        offset: input.offset,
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
          totalPromptTokens: sql<number>`coalesce(sum(${agentSession.promptTokens}), 0)`,
          totalCompletionTokens: sql<number>`coalesce(sum(${agentSession.completionTokens}), 0)`,
          totalTokens: sql<number>`coalesce(sum(${agentSession.totalTokens}), 0)`,
          totalCostMicrocents: sql<number>`coalesce(sum(${agentSession.costMicrocents}), 0)`,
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
        totalPromptTokens: summary?.totalPromptTokens ?? 0,
        totalCompletionTokens: summary?.totalCompletionTokens ?? 0,
        totalTokens: summary?.totalTokens ?? 0,
        totalCostMicrocents: summary?.totalCostMicrocents ?? 0,
        avgDurationMs: Math.round(summary?.avgDurationMs ?? 0),
        totalSteps: summary?.totalSteps ?? 0,
        days: input.days,
      };
    }),

  deleteSession: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        sessionId: z.string(),
      })
    )
    .handler(async ({ input, context }) => {
      await verifyOrgMember(context.session.user.id, input.organizationId);

      await db
        .delete(agentSession)
        .where(
          and(
            eq(agentSession.id, input.sessionId),
            eq(agentSession.organizationId, input.organizationId)
          )
        );

      return { success: true };
    }),
};
