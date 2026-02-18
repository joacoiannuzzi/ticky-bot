import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/sonner";
import { getAppConfig } from "@/functions/get-app-config";
import { getUserSession } from "@/functions/get-user-session";
import type { orpc } from "@/utils/orpc";
import appCss from "../index.css?url";

export interface RouterAppContext {
  orpc: typeof orpc;
  queryClient: QueryClient;
}

const getInitalData = createServerFn({ method: "GET" }).handler(async () => {
  const appConfig = await getAppConfig();
  const session = await getUserSession();
  return { appConfig, session };
});

export const Route = createRootRouteWithContext<RouterAppContext>()({
  beforeLoad: async () => {
    return await getInitalData();
  },
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Ticky Bot",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/favicon.svg",
      },
    ],
  }),

  component: RootDocument,
});

function RootDocument() {
  const { appConfig } = Route.useRouteContext();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="h-svh">
        <Providers emailEnabled={appConfig.emailEnabled}>
          <Outlet />
        </Providers>
        <Toaster richColors />
        <DeploymentTag />
        {/* <TanStackRouterDevtools position="bottom-left" />
        <ReactQueryDevtools buttonPosition="bottom-right" position="bottom" /> */}
        <Scripts />
      </body>
    </html>
  );
}

function DeploymentTag() {
  const date = new Date(__BUILD_DATE__);
  const formatted = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="pointer-events-none fixed right-2 bottom-2 z-50">
      <span className="pointer-events-auto rounded-md bg-muted/80 px-2 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur-sm">
        BETA {formatted}
      </span>
    </div>
  );
}
