import { queryOptions } from "@tanstack/react-query";
import { getActiveMember } from "@/functions/get-active-member";
import { getUserSession } from "@/functions/get-user-session";
import { listAdminUsers } from "@/functions/list-admin-users";

export const sessionQueryOptions = () =>
  queryOptions({
    queryKey: ["session"],
    queryFn: () => getUserSession(),
  });

export const activeMemberQueryOptions = () =>
  queryOptions({
    queryKey: ["active-member"],
    queryFn: () => getActiveMember(),
  });

export const adminUsersQueryOptions = () =>
  queryOptions({
    queryKey: ["admin-users"],
    queryFn: () => listAdminUsers(),
  });
