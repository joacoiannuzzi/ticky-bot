import { AuthView } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";
import { PublicHeader } from "@/components/public-header";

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
    <div className="flex h-full flex-col">
      <PublicHeader showAuthButtons={false} />
      <main className="container mx-auto flex flex-1 items-center justify-center overflow-y-auto">
        <AuthView
          callbackURL={callbackUrl ?? "/dashboard"}
          pathname={authView}
        />
      </main>
    </div>
  );
}
