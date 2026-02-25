import { AuthView } from "@daveyplate/better-auth-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import z from "zod";
import { PublicHeader } from "@/components/public-header";

export const Route = createFileRoute("/auth/$authView")({
  component: RouteComponent,
  validateSearch: z.object({
    redirectTo: z.string().optional(),
    email: z.string().optional(),
  }),
});

function RouteComponent() {
  const { authView } = Route.useParams();
  const { redirectTo, email } = Route.useSearch();

  useEffect(() => {
    if (!email) {
      return;
    }

    const emailInput = document.querySelector<HTMLInputElement>(
      "input[name='email']"
    );
    if (emailInput) {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      nativeInputValueSetter?.call(emailInput, email);
      emailInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, [email]);

  return (
    <div className="flex h-full flex-col">
      <PublicHeader showAuthButtons={false} />
      <main className="container mx-auto flex flex-1 items-center justify-center overflow-y-auto">
        <AuthView callbackURL={redirectTo ?? "/app"} pathname={authView} />
      </main>
    </div>
  );
}
