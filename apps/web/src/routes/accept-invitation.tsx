import { AcceptInvitationCard } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";
import { PublicHeader } from "@/components/public-header";

export const Route = createFileRoute("/accept-invitation")({
  component: RouteComponent,
  validateSearch: z.object({
    invitationId: z.string().optional(),
  }),
});

function RouteComponent() {
  return (
    <div className="flex h-full flex-col">
      <PublicHeader showAuthButtons={false} />
      <main className="container mx-auto flex flex-1 items-center justify-center overflow-y-auto p-4 md:p-6">
        <AcceptInvitationCard />
      </main>
    </div>
  );
}
