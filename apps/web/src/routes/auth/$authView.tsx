import { AuthView } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";

export const Route = createFileRoute("/auth/$authView")({
  component: RouteComponent,
  validateSearch: z.object({
    callbackUrl: z.string().optional(),
  }),
});

function RouteComponent() {
  const { authView } = Route.useParams();
  const { callbackUrl } = Route.useSearch();
  return (
    <main className="container mx-auto flex h-full flex-1 items-center justify-center overflow-y-scroll">
      <AuthView callbackURL={callbackUrl ?? "/"} pathname={authView} />
    </main>
  );
}
