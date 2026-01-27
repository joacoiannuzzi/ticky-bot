import type { AppMentionEvent } from "@slack/web-api";
import { cancelAgent } from "../agent-tracker";
import type { BotState } from "../state";

export class AgentCancelledError extends Error {
  constructor() {
    super("Agent was cancelled by user");
    this.name = "AgentCancelledError";
  }
}

export const isAgentCancelledError = (
  error: unknown
): error is AgentCancelledError => error instanceof AgentCancelledError;

export const createCancellationGuard = async (params: {
  bot: BotState;
  event: AppMentionEvent;
  teamId: string;
}): Promise<{
  orgId: string | null;
  isCancelled: () => Promise<boolean>;
  assertNotCancelled: () => Promise<void>;
  clear: () => Promise<void>;
}> => {
  const org = await params.bot.db.getOrganizationBySlackTeam(params.teamId);

  // If workspace is not linked to an organization, cancellation tracking is disabled
  if (!org) {
    const noOp = async () => {
      // No-op: workspace not linked to organization
    };
    return {
      orgId: null,
      isCancelled: async () => false,
      assertNotCancelled: noOp,
      clear: noOp,
    };
  }

  const clear = async (): Promise<void> =>
    params.bot.db.clearAgentCancellation(
      org.id,
      params.event.ts,
      params.event.channel
    );

  await clear();

  const isCancelled = async (): Promise<boolean> =>
    params.bot.db.isAgentCancelled(
      org.id,
      params.event.ts,
      params.event.channel
    );

  const assertNotCancelled = async (): Promise<void> => {
    const cancelled = await isCancelled();
    if (cancelled) {
      cancelAgent(params.event.ts);
      throw new AgentCancelledError();
    }
  };

  return { orgId: org.id, isCancelled, assertNotCancelled, clear };
};
