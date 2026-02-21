import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { SessionsCard } from "@/components/usage/sessions-card";
import {
  useAdminDeleteSession,
  useSuspenseAdminSessions,
} from "@/hooks/use-agent-sessions";
import type { SessionStatus } from "@/types/agent-sessions";

const parentRoute = getRouteApi("/app/_sidebar/admin/usage");

export const Route = createFileRoute("/app/_sidebar/admin/usage/sessions")({
  component: AdminSessions,
});

function AdminSessions() {
  const { org, days } = parentRoute.useSearch();
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "all">(
    "all"
  );
  const sessions = useSuspenseAdminSessions(org, statusFilter);
  const deleteMutation = useAdminDeleteSession(org, statusFilter, days);
  const showOrganization = !org;

  return (
    <SessionsCard
      deleteMutation={deleteMutation}
      isAdmin
      onStatusFilterChange={setStatusFilter}
      sessions={sessions.data.sessions}
      showOrganization={showOrganization}
      statusFilter={statusFilter}
      total={sessions.data.total}
    />
  );
}
