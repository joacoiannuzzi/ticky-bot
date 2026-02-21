import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Slack, Trash2 } from "lucide-react";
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
import { authClient } from "@/lib/auth-client";
import { sessionQueryOptions } from "@/lib/auth-query-options";
import type { DetailItem } from "@/utils/config-helpers";
import {
  buildSlackUserDetails,
  normalizeAccounts,
} from "@/utils/config-helpers";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/app/_sidebar/integrations")({
  loader: ({ context: { queryClient, orpc } }) =>
    queryClient.ensureQueryData(
      orpc.organization.getAvailableOAuthProviders.queryOptions()
    ),
  component: IntegrationsPage,
});

function UserOAuthCard({
  title,
  description,
  icon,
  oauthEnabled,
  oauthConnected,
  oauthDetails,
  oauthButtonLabel,
  oauthButtonIcon,
  isLoading,
  isConnecting,
  isDisconnecting,
  onConnect,
  onDisconnect,
}: {
  readonly title: string;
  readonly description: string;
  readonly icon: React.ReactNode;
  readonly oauthEnabled: boolean;
  readonly oauthConnected: boolean;
  readonly oauthDetails: DetailItem[];
  readonly oauthButtonLabel: string;
  readonly oauthButtonIcon: React.ReactNode;
  readonly isLoading: boolean;
  readonly isConnecting: boolean;
  readonly isDisconnecting: boolean;
  readonly onConnect: () => void;
  readonly onDisconnect: () => void;
}) {
  const statusBadge = oauthConnected
    ? { text: "Connected", variant: "secondary" as const }
    : { text: "Not connected", variant: "outline" as const };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {icon}
            <CardTitle>{title}</CardTitle>
          </div>
          {isLoading ? (
            <Badge variant="outline">Checking...</Badge>
          ) : (
            <Badge variant={statusBadge.variant}>{statusBadge.text}</Badge>
          )}
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {oauthConnected && oauthDetails.length > 0 && (
          <div className="space-y-1 text-muted-foreground text-xs">
            {oauthDetails.map((detail) => (
              <p key={detail.label}>
                {detail.label}: {detail.value}
              </p>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          {oauthEnabled && (
            <>
              <Button
                disabled={isConnecting || oauthConnected}
                onClick={onConnect}
                variant="outline"
              >
                {oauthButtonIcon}
                <span className="ml-2">
                  {isConnecting ? "Connecting..." : oauthButtonLabel}
                </span>
              </Button>
              {oauthConnected && (
                <Button
                  disabled={isDisconnecting}
                  onClick={onDisconnect}
                  variant="destructive"
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="ml-2">
                    {isDisconnecting ? "Disconnecting..." : "Disconnect"}
                  </span>
                </Button>
              )}
            </>
          )}
        </div>

        {oauthEnabled && !oauthConnected && (
          <p className="text-muted-foreground text-xs">
            We redirect you to {title} to complete the connection.
          </p>
        )}

        {!oauthEnabled && (
          <p className="text-muted-foreground text-xs">
            OAuth is not configured for this provider. Contact your
            administrator.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function IntegrationsPage() {
  const session = useSuspenseQuery(sessionQueryOptions());
  const userEmail = session.data?.user?.email;

  const linkedAccounts = useQuery({
    queryKey: ["auth-accounts"],
    queryFn: () => authClient.listAccounts(),
  });

  const availableOAuthProviders = useSuspenseQuery(
    orpc.organization.getAvailableOAuthProviders.queryOptions()
  );

  const oauthEnabled = availableOAuthProviders.data;

  const slackConnectMutation = useMutation({
    mutationFn: () =>
      authClient.linkSocial({
        provider: "slack",
        callbackURL: window.location.href,
      }),
    onError: (error) => {
      toast.error(`Failed to start connection: ${error.message}`);
    },
  });

  const slackDisconnectMutation = useMutation({
    mutationFn: () => authClient.unlinkAccount({ providerId: "slack" }),
    onSuccess: () => {
      toast.success("Account disconnected successfully");
      linkedAccounts.refetch();
    },
    onError: (error) => {
      toast.error(`Failed to disconnect account: ${error.message}`);
    },
  });

  const accounts = normalizeAccounts(linkedAccounts.data);
  const slackAccount = accounts.find(
    (account) => account.providerId === "slack"
  );
  const slackConnected = accounts.some(
    (account) => account.providerId === "slack"
  );

  const slackDetails = buildSlackUserDetails({
    userEmail,
    account: slackAccount,
  });

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Integrations</h1>
        <p className="text-muted-foreground">
          Connect your personal accounts to allow Ticky Bot to act on your
          behalf.
        </p>
      </div>

      <div className="grid gap-6">
        <UserOAuthCard
          description="Connect your personal Slack account to allow Ticky Bot to act on your behalf."
          icon={<Slack className="h-5 w-5" />}
          isConnecting={slackConnectMutation.isPending}
          isDisconnecting={slackDisconnectMutation.isPending}
          isLoading={linkedAccounts.isLoading}
          oauthButtonIcon={<Slack className="h-4 w-4" />}
          oauthButtonLabel="Connect Slack"
          oauthConnected={slackConnected}
          oauthDetails={slackDetails}
          oauthEnabled={oauthEnabled.slack}
          onConnect={() => slackConnectMutation.mutate()}
          onDisconnect={() => slackDisconnectMutation.mutate()}
          title="Slack"
        />
      </div>
    </main>
  );
}
