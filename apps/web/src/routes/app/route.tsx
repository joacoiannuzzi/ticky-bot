import { SignedIn, SignedOut } from "@daveyplate/better-auth-ui";
import {
  createFileRoute,
  Navigate,
  Outlet,
  redirect,
  useLocation,
} from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import Cookies from "js-cookie";
import { Suspense } from "react";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import Loader from "@/components/loader";
import { SIDEBAR_COOKIE_NAME } from "@/components/ui/sidebar";

const getSidebarDefaultOpen = createIsomorphicFn()
  .server(() => {
    const cookie = getCookie(SIDEBAR_COOKIE_NAME);
    return cookie !== "false";
  })
  .client(() => {
    const cookie = Cookies.get(SIDEBAR_COOKIE_NAME);
    return cookie !== "false";
  });

export const Route = createFileRoute("/app")({
  beforeLoad: ({ location, context }) => {
    const session = context.session;
    if (!session) {
      throw redirect({
        to: "/auth/$authView",
        params: {
          authView: "sign-in",
        },
        search: {
          callbackUrl: location.pathname,
        },
      });
    }
    const sidebarDefaultOpen = getSidebarDefaultOpen();

    return { sidebarDefaultOpen };
  },
  pendingComponent: () => <Loader />,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const location = useLocation();

  return (
    <>
      <SignedIn>
        <Outlet />
        <Suspense>
          <ImpersonationBanner />
        </Suspense>
      </SignedIn>
      <SignedOut>
        <Navigate
          params={{ authView: "sign-in" }}
          search={{ callbackUrl: location.pathname }}
          to="/auth/$authView"
        />
      </SignedOut>
    </>
  );
}
