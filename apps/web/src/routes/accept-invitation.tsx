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
  const { invitationId } = Route.useSearch();

  return (
    <div className="flex h-full flex-col">
      <PublicHeader showAuthButtons={false} />
      <main className="container mx-auto flex flex-1 items-center justify-center overflow-y-auto p-4 md:p-6">
        <div className="w-full max-w-md">
          {invitationId ? (
            <AcceptInvitationCard />
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border p-8 text-center">
              <h2 className="mb-2 font-semibold text-lg">
                Invalid Invitation Link
              </h2>
              <p className="text-muted-foreground">
                This invitation link is missing the required invitation ID.
                Please check the link in your email and try again.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
