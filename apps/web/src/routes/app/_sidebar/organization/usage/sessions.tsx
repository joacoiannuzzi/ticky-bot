import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SessionsCard } from "@/components/usage/sessions-card";
import { useSuspenseSessions } from "@/hooks/use-agent-sessions";
import { activeMemberQueryOptions } from "@/lib/auth-query-options";
import type { SessionStatus } from "@/types/agent-sessions";

export const Route = createFileRoute(
  "/app/_sidebar/organization/usage/sessions"
)({
  component: OrgSessions,
});

function OrgSessions() {
  const activeMember = useSuspenseQuery(activeMemberQueryOptions());
  const organizationId = activeMember.data?.organizationId;

  if (!organizationId) {
    return null;
  }

  return <OrgSessionsContent organizationId={organizationId} />;
}

function OrgSessionsContent({
  organizationId,
}: {
  readonly organizationId: string;
}) {
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "all">(
    "all"
  );
  const sessions = useSuspenseSessions(organizationId, statusFilter);

  return (
    <SessionsCard
      jiraHost={sessions.data.jiraHost}
      onStatusFilterChange={setStatusFilter}
      sessions={sessions.data.sessions}
      slackTeamId={sessions.data.slackTeamId}
      statusFilter={statusFilter}
      total={sessions.data.total}
    />
  );
}
