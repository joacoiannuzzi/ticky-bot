import { Cell, Label, Pie, PieChart } from "recharts";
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

interface ModelEntry {
  readonly model: string;
  readonly count: number;
  readonly totalTokens: number;
  readonly totalCostMicrocents: number;
}

interface ModelDistributionChartProps {
  readonly data: readonly ModelEntry[] | undefined;
}

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const buildChartConfig = (data: readonly ModelEntry[]): ChartConfig =>
  Object.fromEntries([
    ["count", { label: "Sessions" }],
    ...data.map((entry, idx) => [
      entry.model,
      { label: entry.model, color: COLORS[idx % COLORS.length] },
    ]),
  ]);

export function ModelDistributionChart({ data }: ModelDistributionChartProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Model Distribution</CardTitle>
          <CardDescription>No model data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const total = data.reduce((sum, entry) => sum + entry.count, 0);
  const chartConfig = buildChartConfig(data);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Model Distribution</CardTitle>
        <CardDescription>Sessions by model</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer
          className="aspect-auto h-[250px] w-full"
          config={chartConfig}
        >
          <PieChart>
            <ChartTooltip
              content={<ChartTooltipContent hideLabel nameKey="model" />}
              cursor={false}
            />
            <Pie
              data={[...data]}
              dataKey="count"
              innerRadius={60}
              nameKey="model"
              strokeWidth={2}
            >
              {data.map((entry, idx) => (
                <Cell fill={COLORS[idx % COLORS.length]} key={entry.model} />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (!(viewBox && "cx" in viewBox && "cy" in viewBox)) {
                    return null;
                  }
                  return (
                    <text
                      dominantBaseline="middle"
                      textAnchor="middle"
                      x={viewBox.cx}
                      y={viewBox.cy}
                    >
                      <tspan
                        className="fill-foreground font-bold text-3xl"
                        x={viewBox.cx}
                        y={viewBox.cy}
                      >
                        {total}
                      </tspan>
                      <tspan
                        className="fill-muted-foreground"
                        x={viewBox.cx}
                        y={(viewBox.cy ?? 0) + 24}
                      >
                        Sessions
                      </tspan>
                    </text>
                  );
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
