/**
 * Tool Usage Tracker
 * Monitors AI tool calls for analytics
 */

import { z } from "zod";

type ToolUsageStats = Record<
  string,
  { total: number; successful: number; failed: number; totalTime: number }
>;

interface ToolCallSummary {
  toolCalls?: readonly unknown[];
}

// Zod schema for tool call with toolName
const toolCallSchema = z.object({
  toolName: z.string(),
});

export function getToolCallName(toolCall: unknown): string {
  const parsed = toolCallSchema.safeParse(toolCall);
  return parsed.success ? parsed.data.toolName : "unknown";
}

export function summarizeToolUsage(
  steps: readonly ToolCallSummary[]
): ToolUsageStats {
  const toolCalls = steps.flatMap((step) =>
    Array.isArray(step.toolCalls) ? step.toolCalls : []
  );

  const names = toolCalls.map((toolCall) => getToolCallName(toolCall));
  const uniqueNames = [...new Set(names)];

  return Object.fromEntries(
    uniqueNames.map((toolName) => {
      const total = names.filter((n) => n === toolName).length;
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
