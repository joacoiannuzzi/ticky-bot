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
import { formatCost } from "@/utils/format";

interface CostByOrgEntry {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly totalCostMicrocents: number;
  readonly sessionCount: number;
  readonly totalTokens: number;
}

interface CostByOrgChartProps {
  readonly data: readonly CostByOrgEntry[] | undefined;
}

const chartConfig = {
  totalCostMicrocents: { label: "Cost", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function CostByOrgChart({ data }: CostByOrgChartProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Cost by Organization</CardTitle>
          <CardDescription>No cost data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cost by Organization</CardTitle>
        <CardDescription>Total estimated cost per organization</CardDescription>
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
              dataKey="organizationName"
              tickLine={false}
              type="category"
              width={120}
            />
            <XAxis
              axisLine={false}
              tickFormatter={(value: number) => formatCost(value)}
              tickLine={false}
              type="number"
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) => formatCost(Number(value))}
                />
              }
              cursor={false}
            />
            <Bar
              dataKey="totalCostMicrocents"
              fill="var(--color-totalCostMicrocents)"
              radius={4}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
