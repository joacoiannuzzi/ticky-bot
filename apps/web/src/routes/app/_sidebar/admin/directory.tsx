import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, Shield, UserCog } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { authClient } from "@/lib/auth-client";
import { client, orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/app/_sidebar/admin/directory")({
  component: AdminDirectoryPage,
});

type AppRole = "admin" | "user";

interface DirectoryUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  banned: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const normalizeRole = (value: unknown): AppRole =>
  value === "admin" ? "admin" : "user";

const parseDirectoryUser = (value: unknown): DirectoryUser | null => {
  if (!isRecord(value)) {
    return null;
  }

  const id = value.id;
  const name = value.name;
  const email = value.email;

  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof email !== "string"
  ) {
    return null;
  }

  return {
    id,
    name,
    email,
    role: normalizeRole(value.role),
    banned: value.banned === true,
  };
};

const normalizeDirectoryUsers = (value: unknown): readonly DirectoryUser[] => {
  if (!(isRecord(value) && "data" in value && isRecord(value.data))) {
    return [];
  }

  const users = value.data.users;
  if (!Array.isArray(users)) {
    return [];
  }

  return users
    .map((user) => parseDirectoryUser(user))
    .filter((user): user is DirectoryUser => user !== null);
};

function UserManagementCard() {
  const session = authClient.useSession();
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () =>
      authClient.admin.listUsers({
        query: {
          limit: 200,
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      }),
  });
  const [pendingRoles, setPendingRoles] = useState<Record<string, AppRole>>({});

  const setRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AppRole }) =>
      authClient.admin.setRole({ userId, role }),
    onSuccess: () => {
      toast.success("User role updated");
      usersQuery.refetch();
    },
    onError: (error) => {
      toast.error(`Failed to update role: ${error.message}`);
    },
  });

  const impersonateMutation = useMutation({
    mutationFn: (userId: string) =>
      authClient.admin.impersonateUser({ userId }),
    onSuccess: () => {
      toast.success("Impersonation started");
      if (typeof window !== "undefined") {
        window.location.href = "/app";
      }
    },
    onError: (error) => {
      toast.error(`Failed to impersonate user: ${error.message}`);
    },
  });

  const users = normalizeDirectoryUsers(usersQuery.data);
  const currentUserId = session.data?.user?.id;

  const getRoleValue = (user: DirectoryUser): AppRole =>
    pendingRoles[user.id] ?? user.role;

  const updatePendingRole = (userId: string, role: AppRole) => {
    setPendingRoles((prev) => ({
      ...prev,
      [userId]: role,
    }));
  };

  const userContent = (() => {
    if (usersQuery.isLoading) {
      return (
        <div className="flex items-center justify-center py-6">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      );
    }

    if (users.length === 0) {
      return <p className="text-muted-foreground text-sm">No users found.</p>;
    }

    return (
      <div className="space-y-3">
        {users.map((user) => {
          const selectedRole = getRoleValue(user);
          const isCurrentUser = user.id === currentUserId;
          const roleChanged = selectedRole !== user.role;
          const roleUpdating =
            setRoleMutation.isPending &&
            setRoleMutation.variables?.userId === user.id;
          const impersonating =
            impersonateMutation.isPending &&
            impersonateMutation.variables === user.id;

          return (
            <div
              className="flex flex-col gap-3 rounded-lg border p-3 md:flex-row md:items-center md:justify-between"
              key={user.id}
            >
              <div className="space-y-1">
                <p className="font-medium text-sm">{user.name}</p>
                <p className="text-muted-foreground text-xs">{user.email}</p>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{user.role}</Badge>
                  {user.banned ? (
                    <Badge variant="destructive">Banned</Badge>
                  ) : null}
                  {isCurrentUser ? (
                    <Badge variant="secondary">You</Badge>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select
                  onValueChange={(value) =>
                    updatePendingRole(user.id, normalizeRole(value))
                  }
                  value={selectedRole}
                >
                  <SelectTrigger className="w-full sm:w-[140px]">
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  disabled={!roleChanged || roleUpdating || isCurrentUser}
                  onClick={() =>
                    setRoleMutation.mutate({
                      userId: user.id,
                      role: selectedRole,
                    })
                  }
                  variant="outline"
                >
                  {roleUpdating ? "Saving..." : "Save role"}
                </Button>

                <Button
                  disabled={isCurrentUser || impersonating}
                  onClick={() => impersonateMutation.mutate(user.id)}
                  variant="secondary"
                >
                  {impersonating ? "Switching..." : "Impersonate"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    );
  })();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <UserCog className="h-5 w-5" />
          <CardTitle>Users</CardTitle>
        </div>
        <CardDescription>
          Review all users, change application roles, and impersonate a user for
          support workflows.
        </CardDescription>
      </CardHeader>
      <CardContent>{userContent}</CardContent>
    </Card>
  );
}

function OrganizationDirectoryCard() {
  const organizations = useQuery(
    orpc.admin.listOrganizationsWithMembers.queryOptions()
  );

  const toggleCustomAI = useMutation({
    mutationFn: ({
      organizationId,
      allowCustomAI,
    }: {
      organizationId: string;
      allowCustomAI: boolean;
    }) => client.admin.setOrgCustomAIFlag({ organizationId, allowCustomAI }),
    onSuccess: () => {
      toast.success("Custom AI setting updated");
      queryClient.invalidateQueries({
        queryKey:
          orpc.admin.listOrganizationsWithMembers.queryOptions().queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to update setting: ${error.message}`);
    },
  });

  const organizationContent = (() => {
    if (organizations.isLoading) {
      return (
        <div className="flex items-center justify-center py-6">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      );
    }

    if ((organizations.data?.length ?? 0) === 0) {
      return (
        <p className="text-muted-foreground text-sm">No organizations found.</p>
      );
    }

    return (
      <div className="space-y-4">
        {organizations.data?.map((organization) => (
          <div className="rounded-lg border p-3" key={organization.id}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <p className="font-medium text-sm">{organization.name}</p>
              <Badge variant="outline">{organization.slug}</Badge>
              <Badge variant="secondary">
                {organization.memberCount} member
                {organization.memberCount === 1 ? "" : "s"}
              </Badge>
            </div>

            <div className="mb-3 flex items-center gap-2">
              <Switch
                checked={organization.allowCustomAI}
                disabled={
                  toggleCustomAI.isPending &&
                  toggleCustomAI.variables?.organizationId === organization.id
                }
                id={`custom-ai-${organization.id}`}
                onCheckedChange={(checked) =>
                  toggleCustomAI.mutate({
                    organizationId: organization.id,
                    allowCustomAI: checked,
                  })
                }
              />
              <Label
                className="cursor-pointer text-sm"
                htmlFor={`custom-ai-${organization.id}`}
              >
                Allow custom AI provider
              </Label>
            </div>

            <div className="space-y-2">
              {organization.members.map((member) => (
                <div
                  className="flex flex-col gap-1 rounded border bg-muted/30 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                  key={member.id}
                >
                  <div>
                    <p className="font-medium text-sm">{member.user.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {member.user.email}
                    </p>
                  </div>
                  <Badge variant="outline">{member.role}</Badge>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  })();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5" />
          <CardTitle>Organizations</CardTitle>
        </div>
        <CardDescription>
          Browse organizations and their member list with assigned org roles.
        </CardDescription>
      </CardHeader>
      <CardContent>{organizationContent}</CardContent>
    </Card>
  );
}

function AdminDirectoryPage() {
  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6" />
          <h1 className="font-bold text-2xl">User & Organization Directory</h1>
        </div>
        <p className="text-muted-foreground">
          Manage user roles, impersonation, and organization membership details.
        </p>
      </div>

      <div className="grid gap-6">
        <UserManagementCard />
        <OrganizationDirectoryCard />
      </div>
    </main>
  );
}
