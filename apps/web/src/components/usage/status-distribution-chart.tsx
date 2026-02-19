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

interface StatusEntry {
  readonly status: string;
  readonly count: number;
}

interface StatusDistributionChartProps {
  readonly data: readonly StatusEntry[] | undefined;
}

const STATUS_COLORS: Record<string, string> = {
  completed: "var(--chart-1)",
  failed: "var(--chart-2)",
  cancelled: "var(--chart-3)",
  running: "var(--chart-4)",
};

const chartConfig = {
  count: { label: "Sessions" },
  completed: { label: "Completed", color: "var(--chart-1)" },
  failed: { label: "Failed", color: "var(--chart-2)" },
  cancelled: { label: "Cancelled", color: "var(--chart-3)" },
  running: { label: "Running", color: "var(--chart-4)" },
} satisfies ChartConfig;

export function StatusDistributionChart({
  data,
}: StatusDistributionChartProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Status Distribution</CardTitle>
          <CardDescription>No session data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const total = data.reduce((sum, entry) => sum + entry.count, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status Distribution</CardTitle>
        <CardDescription>Sessions by status</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer
          className="aspect-auto h-[250px] w-full"
          config={chartConfig}
        >
          <PieChart>
            <ChartTooltip
              content={<ChartTooltipContent hideLabel nameKey="status" />}
              cursor={false}
            />
            <Pie
              data={[...data]}
              dataKey="count"
              innerRadius={60}
              nameKey="status"
              strokeWidth={2}
            >
              {data.map((entry) => (
                <Cell
                  fill={STATUS_COLORS[entry.status] ?? "var(--chart-5)"}
                  key={entry.status}
                />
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
