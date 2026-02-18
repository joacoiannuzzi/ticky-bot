import { AuthQueryProvider } from "@daveyplate/better-auth-tanstack";
import { AuthUIProviderTanstack } from "@daveyplate/better-auth-ui/tanstack";
import { Link, useRouter } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

interface ProvidersProps {
  readonly children: ReactNode;
  readonly emailEnabled: boolean;
}

export function Providers({ children, emailEnabled }: ProvidersProps) {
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
            basePath: "/app/account",
          }}
          authClient={authClient}
          changeEmail
          deleteUser={{
            verification: emailEnabled,
          }}
          emailOTP={false}
          emailVerification={emailEnabled}
          Link={({ href, ...props }) => <Link to={href} {...props} />}
          nameRequired={false}
          navigate={(href) => router.navigate({ href })}
          onSessionChange={() => {
            router.invalidate();
          }}
          optimistic={true}
          organization={{
            basePath: "/app/organization",
          }}
          persistClient={false}
          replace={(href) => router.navigate({ href, replace: true })}
          signUp={{
            fields: [],
          }}
          social={{
            providers: ["slack"],
          }}
        >
          {children}
        </AuthUIProviderTanstack>
      </AuthQueryProvider>
    </ThemeProvider>
  );
}
