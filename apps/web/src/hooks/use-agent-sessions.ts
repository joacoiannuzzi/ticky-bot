import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SessionStatus } from "@/types/agent-sessions";
import { orpc, queryClient } from "@/utils/orpc";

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

// ── Suspense org hooks ──────────────────────────────────────────────

export const useSuspenseUsageSummary = (organizationId: string, days: number) =>
  useSuspenseQuery(
    orpc.agentSessions.getUsageSummary.queryOptions({
      input: { organizationId, days },
    })
  );

export const useSuspenseSessions = (
  organizationId: string,
  statusFilter: SessionStatus | "all"
) =>
  useSuspenseQuery(
    orpc.agentSessions.getSessions.queryOptions({
      input: {
        organizationId,
        limit: 50,
        offset: 0,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      },
    })
  );

export const useSuspenseAnalyticsOverview = (
  organizationId: string,
  days: number
) =>
  useSuspenseQuery(
    orpc.agentSessions.getAnalyticsOverview.queryOptions({
      input: { organizationId, days },
    })
  );

export const useSuspenseTopUsers = (organizationId: string, days: number) =>
  useSuspenseQuery(
    orpc.agentSessions.getTopUsers.queryOptions({
      input: { organizationId, days },
    })
  );

export const useSuspenseDurationTrend = (
  organizationId: string,
  days: number
) =>
  useSuspenseQuery(
    orpc.agentSessions.getDurationTrend.queryOptions({
      input: { organizationId, days },
    })
  );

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
  useMutation(
    orpc.admin.deleteUsageSession.mutationOptions({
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
    })
  );

// ── Suspense admin hooks ────────────────────────────────────────────

export const useSuspenseAdminUsageSummary = (
  organizationId: string | undefined,
  days: number
) =>
  useSuspenseQuery(
    orpc.admin.getUsageSummary.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    })
  );

export const useSuspenseAdminSessions = (
  organizationId: string | undefined,
  statusFilter: SessionStatus | "all"
) =>
  useSuspenseQuery(
    orpc.admin.getUsageSessions.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        limit: 50,
        offset: 0,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      },
    })
  );

export const useSuspenseAdminAnalyticsOverview = (
  organizationId: string | undefined,
  days: number
) =>
  useSuspenseQuery(
    orpc.admin.getAnalyticsOverview.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    })
  );

export const useSuspenseAdminTopUsers = (
  organizationId: string | undefined,
  days: number
) =>
  useSuspenseQuery(
    orpc.admin.getTopUsers.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    })
  );

export const useSuspenseAdminCostByOrg = (days: number) =>
  useSuspenseQuery(
    orpc.admin.getCostByOrg.queryOptions({
      input: { days },
    })
  );

export const useSuspenseAdminModelAndToolBreakdown = (
  organizationId: string | undefined,
  days: number
) =>
  useSuspenseQuery(
    orpc.admin.getModelAndToolBreakdown.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    })
  );

export const useSuspenseAdminDurationTrend = (
  organizationId: string | undefined,
  days: number
) =>
  useSuspenseQuery(
    orpc.admin.getDurationTrend.queryOptions({
      input: {
        ...(organizationId ? { organizationId } : {}),
        days,
      },
    })
  );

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
