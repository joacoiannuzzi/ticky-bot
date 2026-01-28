import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { getUserSession } from "@/functions/get-user-session";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_authenticated/_sidebar/dashboard")({
  component: RouteComponent,
  beforeLoad: async () => {
    const session = await getUserSession();
    return { session };
  },
  loader: ({ context }) => {
    if (!context.session) {
      throw redirect({
        to: "/auth/$authView",
        params: {
          authView: "sign-in",
        },
      });
    }
  },
});

function RouteComponent() {
  const { session } = Route.useRouteContext();

  const privateData = useQuery(orpc.privateData.queryOptions());

  return (
    <div>
      <h1>Dashboard</h1>
      <p>Welcome {session?.user.name}</p>
      <p>API: {privateData.data?.message}</p>
    </div>
  );
}
