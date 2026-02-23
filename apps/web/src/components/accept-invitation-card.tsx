import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { CheckIcon, Loader2, MailWarningIcon, XIcon } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth-client";

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

function getRoleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

function AcceptInvitationSkeleton(): React.ReactElement {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <Skeleton className="my-1 h-5 w-40" />
        <Skeleton className="my-0.5 h-3.5 w-64" />
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Card className="flex flex-row items-center p-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="ml-3 flex flex-col gap-1">
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="ml-auto h-4 w-14" />
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </CardContent>
    </Card>
  );
}

interface AcceptInvitationCardProps {
  readonly invitationId: string;
}

export function AcceptInvitationCard({
  invitationId,
}: AcceptInvitationCardProps): React.ReactElement | null {
  const navigate = useNavigate();
  const router = useRouter();

  const {
    data: invitation,
    isPending,
    error,
  } = useQuery({
    queryKey: ["invitation", invitationId],
    queryFn: () =>
      authClient.organization
        .getInvitation({ query: { id: invitationId } })
        .then(({ data, error: apiError }) => {
          if (apiError) {
            return {
              _error: apiError.message ?? "Unknown error",
              _status: apiError.status,
            };
          }
          return data;
        }),
    retry: false,
  });

  const isEmailMismatch =
    invitation && "_error" in invitation && invitation._status === 403;

  useEffect(() => {
    if (isPending || !invitation || isEmailMismatch) {
      return;
    }

    if (error || "_error" in invitation) {
      toast.error("Invitation not found");
      navigate({ to: "/app" });
      return;
    }

    if (
      invitation.status !== "pending" ||
      new Date(invitation.expiresAt) < new Date()
    ) {
      toast.error(
        new Date(invitation.expiresAt) < new Date()
          ? "This invitation has expired"
          : "This invitation is no longer valid"
      );
      navigate({ to: "/app" });
    }
  }, [invitation, isPending, isEmailMismatch, error, navigate]);

  const acceptMutation = useMutation({
    mutationFn: () =>
      authClient.organization
        .acceptInvitation({ invitationId })
        .then(({ data, error: apiError }) => {
          if (apiError) {
            toast.error(apiError.message ?? "Failed to accept invitation");
            return;
          }
          toast.success("Invitation accepted");
          navigate({ to: "/app" });
          return data;
        }),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      authClient.organization
        .rejectInvitation({ invitationId })
        .then(({ data, error: apiError }) => {
          if (apiError) {
            toast.error(apiError.message ?? "Failed to reject invitation");
            return;
          }
          toast.success("Invitation rejected");
          navigate({ to: "/app" });
          return data;
        }),
  });

  const isProcessing = acceptMutation.isPending || rejectMutation.isPending;

  if (isPending || !invitation) {
    return <AcceptInvitationSkeleton />;
  }

  if (isEmailMismatch) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <MailWarningIcon className="size-10 text-muted-foreground" />
          <CardTitle className="text-lg md:text-xl">Email Mismatch</CardTitle>
          <CardDescription className="text-xs md:text-sm">
            This invitation was sent to a different email address. Please sign
            in with the email that received the invitation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            onClick={async () => {
              await authClient.signOut();
              router.invalidate();
            }}
            variant="outline"
          >
            Sign in with a different account
          </Button>
        </CardContent>
      </Card>
    );
  }

  if ("_error" in invitation) {
    return null;
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <CardTitle className="text-lg md:text-xl">Accept Invitation</CardTitle>
        <CardDescription className="text-xs md:text-sm">
          You&apos;ve been invited to join an organization
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <Card className="flex flex-row items-center p-4">
          <div className="flex size-10 items-center justify-center rounded-full bg-muted font-semibold text-sm">
            {invitation.organizationName.charAt(0).toUpperCase()}
          </div>
          <div className="ml-3">
            <span className="font-medium text-sm">
              {invitation.organizationName}
            </span>
          </div>
          <p className="ml-auto text-muted-foreground text-sm">
            {getRoleLabel(invitation.role)}
          </p>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Button
            disabled={isProcessing}
            onClick={() => rejectMutation.mutate()}
            variant="outline"
          >
            {rejectMutation.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <XIcon />
            )}
            Decline
          </Button>

          <Button
            disabled={isProcessing}
            onClick={() => acceptMutation.mutate()}
          >
            {acceptMutation.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CheckIcon />
            )}
            Accept
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
