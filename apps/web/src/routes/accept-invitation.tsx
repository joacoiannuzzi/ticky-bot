import { AcceptInvitationCard } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";

export const Route = createFileRoute("/accept-invitation")({
  component: RouteComponent,
  validateSearch: z.object({
    invitationId: z.string(),
  }),
});

function RouteComponent() {
  return (
    <div className="container mx-auto flex h-full grow flex-col items-center justify-center gap-3 self-center overflow-y-scroll p-4 md:p-6">
      <AcceptInvitationCard />
    </div>
  );
}
