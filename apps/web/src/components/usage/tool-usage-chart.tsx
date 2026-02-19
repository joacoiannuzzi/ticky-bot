import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

interface ToolUsageEntry {
  readonly tool: string;
  readonly totalCalls: number;
  readonly successfulCalls: number;
  readonly failedCalls: number;
  readonly avgTimeMs: number;
}

interface ToolUsageChartProps {
  readonly data: readonly ToolUsageEntry[] | undefined;
}

const chartConfig = {
  successfulCalls: { label: "Successful", color: "var(--chart-1)" },
  failedCalls: { label: "Failed", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function ToolUsageChart({ data }: ToolUsageChartProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Tool Usage</CardTitle>
          <CardDescription>No tool usage data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tool Usage</CardTitle>
        <CardDescription>
          Tool calls breakdown (successful vs failed)
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer
          className="aspect-auto h-[250px] w-full"
          config={chartConfig}
        >
          <BarChart data={[...data]} layout="vertical">
            <CartesianGrid horizontal={false} />
            <YAxis
              axisLine={false}
              dataKey="tool"
              tickLine={false}
              type="category"
              width={120}
            />
            <XAxis axisLine={false} tickLine={false} type="number" />
            <ChartTooltip content={<ChartTooltipContent />} cursor={false} />
            <Bar
              dataKey="successfulCalls"
              fill="var(--color-successfulCalls)"
              radius={[0, 0, 0, 0]}
              stackId="a"
            />
            <Bar
              dataKey="failedCalls"
              fill="var(--color-failedCalls)"
              radius={[0, 4, 4, 0]}
              stackId="a"
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
