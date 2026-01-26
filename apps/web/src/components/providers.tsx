import { AuthQueryProvider } from "@daveyplate/better-auth-tanstack";
import { AuthUIProviderTanstack } from "@daveyplate/better-auth-ui/tanstack";
import { Link, useRouter } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      disableTransitionOnChange
      enableSystem
    >
      <AuthQueryProvider>
        <AuthUIProviderTanstack
          account={{
            fields: ["name"],
          }}
          authClient={authClient}
          changeEmail
          deleteUser={{
            verification: true,
          }}
          Link={({ href, ...props }) => <Link to={href} {...props} />}
          nameRequired={false}
          navigate={(href) => router.navigate({ href })}
          onSessionChange={() => {
            router.invalidate();
          }}
          optimistic={true}
          organization={{}}
          persistClient={false}
          replace={(href) => router.navigate({ href, replace: true })}
        >
          {children}
        </AuthUIProviderTanstack>
      </AuthQueryProvider>
    </ThemeProvider>
  );
}
