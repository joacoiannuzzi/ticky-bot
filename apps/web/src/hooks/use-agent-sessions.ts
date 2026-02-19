import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SessionStatus } from "@/types/agent-sessions";
import { client, orpc, queryClient } from "@/utils/orpc";

export const useUsageSummary = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.agentSessions.getUsageSummary.queryOptions({
      input: {
        organizationId: organizationId ?? "",
        days,
      },
    }),
    enabled: Boolean(organizationId),
  });

export const useSessions = (
  organizationId: string | undefined,
  statusFilter: SessionStatus | "all"
) =>
  useQuery({
    ...orpc.agentSessions.getSessions.queryOptions({
      input: {
        organizationId: organizationId ?? "",
        limit: 50,
        offset: 0,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      },
    }),
    enabled: Boolean(organizationId),
  });

// ── Admin hooks ──────────────────────────────────────────────────────

export const useAdminUsageSummary = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.admin.getUsageSummary.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    }),
  });

export const useAdminSessions = (
  organizationId: string | undefined,
  statusFilter: SessionStatus | "all"
) =>
  useQuery({
    ...orpc.admin.getUsageSessions.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        limit: 50,
        offset: 0,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      },
    }),
  });

export const useAdminDeleteSession = (
  organizationId: string | undefined,
  statusFilter: SessionStatus | "all",
  days: number
) =>
  useMutation({
    mutationFn: ({
      sessionId,
      sessionOrgId,
    }: {
      readonly sessionId: string;
      readonly sessionOrgId: string;
    }) =>
      client.admin.deleteUsageSession({
        sessionId,
        organizationId: sessionOrgId,
      }),
    onSuccess: () => {
      toast.success("Session deleted");
      queryClient.invalidateQueries({
        queryKey: orpc.admin.getUsageSessions.queryOptions({
          input: {
            ...(organizationId ? { organizationId } : {}),
            limit: 50,
            offset: 0,
            ...(statusFilter !== "all" ? { status: statusFilter } : {}),
          },
        }).queryKey,
      });
      queryClient.invalidateQueries({
        queryKey: orpc.admin.getUsageSummary.queryOptions({
          input: {
            ...(organizationId ? { organizationId } : {}),
            days,
          },
        }).queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to delete session: ${error.message}`);
    },
  });

// ── Org analytics hooks ─────────────────────────────────────────────

export const useAnalyticsOverview = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.agentSessions.getAnalyticsOverview.queryOptions({
      input: { organizationId: organizationId ?? "", days },
    }),
    enabled: Boolean(organizationId),
  });

export const useTopUsers = (organizationId: string | undefined, days: number) =>
  useQuery({
    ...orpc.agentSessions.getTopUsers.queryOptions({
      input: { organizationId: organizationId ?? "", days },
    }),
    enabled: Boolean(organizationId),
  });

export const useDurationTrend = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.agentSessions.getDurationTrend.queryOptions({
      input: { organizationId: organizationId ?? "", days },
    }),
    enabled: Boolean(organizationId),
  });

// ── Admin analytics hooks ───────────────────────────────────────────

export const useAdminAnalyticsOverview = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.admin.getAnalyticsOverview.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    }),
  });

export const useAdminTopUsers = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.admin.getTopUsers.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    }),
  });

export const useAdminCostByOrg = (days: number) =>
  useQuery({
    ...orpc.admin.getCostByOrg.queryOptions({
      input: { days },
    }),
  });

export const useAdminModelAndToolBreakdown = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.admin.getModelAndToolBreakdown.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    }),
  });

export const useAdminDurationTrend = (
  organizationId: string | undefined,
  days: number
) =>
  useQuery({
    ...orpc.admin.getDurationTrend.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    }),
  });
