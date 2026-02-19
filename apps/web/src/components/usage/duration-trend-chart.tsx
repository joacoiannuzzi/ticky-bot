import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
import { formatDuration } from "@/utils/format";

interface DurationTrendEntry {
  readonly date: string;
  readonly avgDurationMs: number;
  readonly sessionCount: number;
}

interface DurationTrendChartProps {
  readonly data: readonly DurationTrendEntry[] | undefined;
}

const chartConfig = {
  avgDurationMs: { label: "Avg Duration", color: "var(--chart-1)" },
} satisfies ChartConfig;

const formatDateLabel = (value: string): string =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

export function DurationTrendChart({ data }: DurationTrendChartProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Duration Trend</CardTitle>
          <CardDescription>No session data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Duration Trend</CardTitle>
        <CardDescription>Average session duration per day</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer
          className="aspect-auto h-[250px] w-full"
          config={chartConfig}
        >
          <AreaChart data={[...data]}>
            <defs>
              <linearGradient id="fillDuration" x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="5%"
                  stopColor="var(--color-avgDurationMs)"
                  stopOpacity={0.8}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-avgDurationMs)"
                  stopOpacity={0.1}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="date"
              minTickGap={32}
              tickFormatter={formatDateLabel}
              tickLine={false}
              tickMargin={8}
            />
            <YAxis
              axisLine={false}
              tickFormatter={(value: number) => formatDuration(value)}
              tickLine={false}
              width={60}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) => formatDuration(Number(value))}
                  indicator="dot"
                  labelFormatter={formatDateLabel}
                />
              }
              cursor={false}
            />
            <Area
              dataKey="avgDurationMs"
              fill="url(#fillDuration)"
              stroke="var(--color-avgDurationMs)"
              type="monotone"
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
