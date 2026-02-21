/**
 * Agent Session Store
 * Tracks AI agent invocations with usage metrics
 */

import { type db, schema } from "@ticky-bot/db";
import { eq } from "drizzle-orm";
import type {
  AgentSessionComplete,
  AgentSessionCreate,
  AgentSessionUsage,
} from "./types";

const { agentSession } = schema;

type DatabaseClient = typeof db;

export const createAgentSessionStore = (_db: DatabaseClient) => {
  const createAgentSession = async (
    data: AgentSessionCreate
  ): Promise<void> => {
    await _db.insert(agentSession).values({
      id: data.id,
      organizationId: data.organizationId,
      status: "running",
      model: data.model ?? null,
      provider: data.provider ?? null,
      slackChannelId: data.slackChannelId ?? null,
      slackThreadTs: data.slackThreadTs ?? null,
      slackUserId: data.slackUserId ?? null,
      slackUserEmail: data.slackUserEmail ?? null,
      startedAt: data.startedAt,
    });
  };

  const completeAgentSession = async (
    id: string,
    data: AgentSessionComplete
  ): Promise<void> => {
    await _db
      .update(agentSession)
      .set({
        status: "completed",
        promptTokens: data.promptTokens,
        completionTokens: data.completionTokens,
        totalTokens: data.totalTokens,
        costMicrocents: data.costMicrocents,
        durationMs: data.durationMs,
        stepCount: data.stepCount,
        ticketKeys:
          data.ticketKeys && data.ticketKeys.length > 0
            ? JSON.stringify(data.ticketKeys)
            : null,
        jiraHost: data.jiraHost ?? null,
        toolUsage: data.toolUsage ? JSON.stringify(data.toolUsage) : null,
        completedAt: new Date(),
      })
      .where(eq(agentSession.id, id));
  };

  const failAgentSession = async (
    id: string,
    errorMessage: string,
    usage?: AgentSessionUsage
  ): Promise<void> => {
    await _db
      .update(agentSession)
      .set({
        status: "failed",
        errorMessage,
        completedAt: new Date(),
        durationMs: await computeDurationMs(_db, id),
        ...(usage && {
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          totalTokens: usage.totalTokens,
          costMicrocents: usage.costMicrocents,
          stepCount: usage.stepCount,
          toolUsage: usage.toolUsage ? JSON.stringify(usage.toolUsage) : null,
        }),
      })
      .where(eq(agentSession.id, id));
  };

  const cancelAgentSession = async (
    id: string,
    usage?: AgentSessionUsage
  ): Promise<void> => {
    await _db
      .update(agentSession)
      .set({
        status: "cancelled",
        completedAt: new Date(),
        durationMs: await computeDurationMs(_db, id),
        ...(usage && {
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          totalTokens: usage.totalTokens,
          costMicrocents: usage.costMicrocents,
          stepCount: usage.stepCount,
          toolUsage: usage.toolUsage ? JSON.stringify(usage.toolUsage) : null,
        }),
      })
      .where(eq(agentSession.id, id));
  };

  const failOrphanedSessions = async (): Promise<number> => {
    const rows = await _db
      .update(agentSession)
      .set({
        status: "failed",
        errorMessage: "Session orphaned by server shutdown",
        completedAt: new Date(),
      })
      .where(eq(agentSession.status, "running"))
      .returning({ id: agentSession.id });

    return rows.length;
  };

  return {
    createAgentSession,
    completeAgentSession,
    failAgentSession,
    cancelAgentSession,
    failOrphanedSessions,
  };
};

const computeDurationMs = async (
  _db: DatabaseClient,
  id: string
): Promise<number | null> => {
  const record = await _db.query.agentSession.findFirst({
    where: eq(agentSession.id, id),
    columns: { startedAt: true },
  });

  if (!record?.startedAt) {
    return null;
  }

  return Date.now() - record.startedAt.getTime();
};
