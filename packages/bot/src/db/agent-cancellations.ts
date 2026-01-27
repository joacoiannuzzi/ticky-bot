import { type db, schema } from "@ticky-bot/db";
import { and, eq } from "drizzle-orm";

const { agentCancellation } = schema;

type DatabaseClient = typeof db;

export const createAgentCancellationStore = (_db: DatabaseClient) => {
  const isAgentCancelled = async (
    organizationId: string,
    threadTs: string,
    channelId: string
  ): Promise<boolean> => {
    const result = await _db.query.agentCancellation.findFirst({
      where: and(
        eq(agentCancellation.organizationId, organizationId),
        eq(agentCancellation.threadTs, threadTs),
        eq(agentCancellation.channelId, channelId)
      ),
    });

    return Boolean(result);
  };

  const markAgentCancelled = async (
    organizationId: string,
    threadTs: string,
    channelId: string
  ): Promise<void> => {
    await _db
      .insert(agentCancellation)
      .values({
        organizationId,
        threadTs,
        channelId,
      })
      .onConflictDoUpdate({
        target: [
          agentCancellation.organizationId,
          agentCancellation.threadTs,
          agentCancellation.channelId,
        ],
        set: {
          cancelledAt: new Date(),
        },
      });
  };

  const clearAgentCancellation = async (
    organizationId: string,
    threadTs: string,
    channelId: string
  ): Promise<void> => {
    await _db
      .delete(agentCancellation)
      .where(
        and(
          eq(agentCancellation.organizationId, organizationId),
          eq(agentCancellation.threadTs, threadTs),
          eq(agentCancellation.channelId, channelId)
        )
      );
  };

  return {
    isAgentCancelled,
    markAgentCancelled,
    clearAgentCancellation,
  };
};
