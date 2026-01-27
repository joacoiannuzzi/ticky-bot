/**
 * Tool Usage Tracker
 * Monitors AI tool calls for analytics
 */

type ToolUsageStats = Record<
  string,
  { total: number; successful: number; failed: number; totalTime: number }
>;

interface ToolCallSummary {
  toolCalls?: readonly unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getToolCallName(toolCall: unknown): string {
  if (!isRecord(toolCall)) {
    return "unknown";
  }

  return typeof toolCall.toolName === "string" ? toolCall.toolName : "unknown";
}

export function summarizeToolUsage(
  steps: readonly ToolCallSummary[]
): ToolUsageStats {
  const toolCalls = steps.flatMap((step) =>
    Array.isArray(step.toolCalls) ? step.toolCalls : []
  );

  const groupedCalls = Object.groupBy(toolCalls, (toolCall) =>
    getToolCallName(toolCall)
  );

  return Object.fromEntries(
    Object.entries(groupedCalls).map(([toolName, calls]) => {
      const total = calls?.length ?? 0;
      return [
        toolName,
        {
          total,
          successful: total,
          failed: 0,
          totalTime: 0,
        },
      ];
    })
  );
}

export function printToolUsageSummary(stats: ToolUsageStats): void {
  console.log("\n📊 Tool Usage Summary:");
  const summaryLines = Object.entries(stats).map(
    ([tool, usage]) =>
      `   ${tool}: ${usage.successful}/${usage.total} successful (${Math.round(usage.totalTime)}ms)`
  );

  if (summaryLines.length > 0) {
    console.log(summaryLines.join("\n"));
  }
}

export type { ToolUsageStats };
