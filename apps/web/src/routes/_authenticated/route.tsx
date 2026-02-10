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
import Loader from "@/components/loader";
import { SIDEBAR_COOKIE_NAME } from "@/components/ui/sidebar";
import { getAppConfig } from "@/functions/get-app-config";
import { getUserSession } from "@/functions/get-user-session";

const getSidebarState = createIsomorphicFn()
  .server(() => {
    const sidebarStateCookie = getCookie(SIDEBAR_COOKIE_NAME);
    const sidebarState = sidebarStateCookie === "true";
    return sidebarState;
  })
  .client(() => {
    const sidebarState = Cookies.get(SIDEBAR_COOKIE_NAME);
    return sidebarState === "true";
  });

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    const [session, appConfig] = await Promise.all([
      getUserSession(),
      getAppConfig(),
    ]);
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
    const sidebarState = getSidebarState();
    const appMode = appConfig.appMode;
    return { sidebarState, appMode };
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
