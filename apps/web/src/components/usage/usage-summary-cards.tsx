import { Activity, Clock, DollarSign, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCost, formatDuration, formatTokens } from "@/utils/format";

interface UsageSummaryData {
  readonly totalSessions: number;
  readonly completedSessions: number;
  readonly failedSessions: number;
  readonly totalTokens: number;
  readonly totalPromptTokens: number;
  readonly totalCompletionTokens: number;
  readonly totalCostMicrocents: number;
  readonly avgDurationMs: number;
  readonly totalSteps: number;
}

interface UsageSummaryCardsProps {
  readonly data: UsageSummaryData | undefined;
  readonly days: number;
}

export function UsageSummaryCards({ data, days }: UsageSummaryCardsProps) {
  return (
    <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="font-medium text-sm">Total Sessions</CardTitle>
          <Activity className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="font-bold text-2xl">{data?.totalSessions ?? 0}</div>
          <p className="text-muted-foreground text-xs">
            {data?.completedSessions ?? 0} completed,{" "}
            {data?.failedSessions ?? 0} failed
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="font-medium text-sm">Total Tokens</CardTitle>
          <Zap className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="font-bold text-2xl">
            {formatTokens(data?.totalTokens ?? 0)}
          </div>
          <p className="text-muted-foreground text-xs">
            {formatTokens(data?.totalPromptTokens ?? 0)} prompt +{" "}
            {formatTokens(data?.totalCompletionTokens ?? 0)} completion
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="font-medium text-sm">Estimated Cost</CardTitle>
          <DollarSign className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="font-bold text-2xl">
            {formatCost(data?.totalCostMicrocents ?? 0)}
          </div>
          <p className="text-muted-foreground text-xs">Last {days} days</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="font-medium text-sm">Avg Duration</CardTitle>
          <Clock className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="font-bold text-2xl">
            {formatDuration(data?.avgDurationMs ?? 0)}
          </div>
          <p className="text-muted-foreground text-xs">
            {data?.totalSteps ?? 0} total steps
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
