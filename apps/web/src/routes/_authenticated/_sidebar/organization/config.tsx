import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Github, Link2, Settings, Slack } from "lucide-react";
import { ResultAsync } from "neverthrow";
import { useState } from "react";
import { toast } from "sonner";
import { ConnectionCard } from "@/components/connection-card";
import { RepositoryAccessCard } from "@/components/repository-access-card";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { getErrorMessage } from "@/lib/utils";
import {
  buildGithubDetails,
  buildJiraDetails,
  buildSlackDetails,
  getSlackInstallLabel,
  normalizeAccounts,
} from "@/utils/config-helpers";
import { client, orpc } from "@/utils/orpc";

const withLoadingState = <T,>(
  operation: () => Promise<T>,
  setLoading: (value: boolean) => void,
  errorMessage: string
): Promise<T | undefined> => {
  setLoading(true);
  return ResultAsync.fromPromise(
    operation(),
    (error) => new Error(getErrorMessage(error, errorMessage))
  )
    .match(
      (result) => result,
      (error) => {
        toast.error(error.message);
        return undefined;
      }
    )
    .finally(() => setLoading(false));
};

export const Route = createFileRoute(
  "/_authenticated/_sidebar/organization/config"
)({
  component: OrganizationConfigPage,
});

function OrganizationConfigPage() {
  const activeOrgId = authClient.useActiveOrganization().data?.id;
  const session = authClient.useSession();

  const settings = useQuery({
    ...orpc.organization.getSettings.queryOptions({
      input: { organizationId: activeOrgId ?? "" },
    }),
    enabled: Boolean(activeOrgId),
  });

  const [isSlackConnecting, setIsSlackConnecting] = useState(false);
  const [isSlackInstalling, setIsSlackInstalling] = useState(false);
  const [isSlackDisconnecting, setIsSlackDisconnecting] = useState(false);
  const [isJiraConnecting, setIsJiraConnecting] = useState(false);
  const [isGithubConnecting, setIsGithubConnecting] = useState(false);

  const linkedAccounts = useQuery({
    queryKey: ["auth-accounts"],
    queryFn: () => authClient.listAccounts(),
  });

  const handleConnect = async (
    provider: "slack" | "atlassian" | "github",
    setConnecting: (value: boolean) => void
  ) => {
    if (typeof window === "undefined") {
      return;
    }

    await withLoadingState(
      () =>
        authClient.linkSocial({
          provider,
          callbackURL: window.location.href,
        }),
      setConnecting,
      "Failed to start connection"
    );
  };

  const handleSlackInstall = async () => {
    if (typeof window === "undefined" || !activeOrgId) {
      return;
    }

    const result = await withLoadingState(
      () => client.botInstaller.install({ organizationId: activeOrgId }),
      setIsSlackInstalling,
      "Failed to start Slack installation"
    );

    if (result?.redirectUrl) {
      window.location.href = result.redirectUrl;
    }
  };

  const handleSlackDisconnect = async () => {
    if (typeof window === "undefined" || !activeOrgId) {
      return;
    }

    const result = await withLoadingState(
      () => client.botInstaller.disconnect({ organizationId: activeOrgId }),
      setIsSlackDisconnecting,
      "Failed to disconnect Slack"
    );

    if (result?.redirectUrl) {
      window.location.href = result.redirectUrl;
    }
  };

  if (!activeOrgId) {
    return (
      <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
        <div className="flex flex-col items-center justify-center py-12">
          <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="mb-2 font-semibold text-lg">
            No Organization Selected
          </h2>
          <p className="text-center text-muted-foreground">
            Please select an organization from the sidebar to manage its
            settings.
          </p>
        </div>
      </main>
    );
  }

  if (settings.isLoading) {
    return (
      <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </main>
    );
  }

  const organization = settings.data?.organization;
  const userEmail = session.data?.user?.email;
  const accounts = normalizeAccounts(linkedAccounts.data);
  const providerIds = new Set(accounts.map((account) => account.providerId));
  const slackAccount = accounts.find(
    (account) => account.providerId === "slack"
  );
  const slackAppInstalled = Boolean(organization?.slackTeamId);
  const jiraAccount = accounts.find(
    (account) => account.providerId === "atlassian"
  );
  const githubAccount = accounts.find(
    (account) => account.providerId === "github"
  );
  const slackConnected = providerIds.has("slack");
  const jiraConnected = providerIds.has("atlassian");
  const githubConnected = providerIds.has("github");

  const slackDetails = buildSlackDetails({
    organization: organization ?? null,
    userEmail,
    account: slackAccount,
  });
  const slackInstallLabel = getSlackInstallLabel(
    isSlackInstalling,
    slackAppInstalled
  );
  const jiraDetails = buildJiraDetails({
    userEmail,
    account: jiraAccount,
  });
  const githubDetails = buildGithubDetails({
    userEmail,
    account: githubAccount,
  });

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Organization Settings</h1>
        <p className="text-muted-foreground">
          Manage your organization's Ticky Bot integration settings
        </p>
      </div>

      <div className="grid gap-6">
        <ConnectionCard
          buttonIcon={<Slack className="h-4 w-4" />}
          buttonLabel="Connect Slack"
          connected={slackConnected}
          description="Connect your Slack account and install the bot for workspace automation."
          details={slackDetails}
          icon={<Slack className="h-5 w-5" />}
          isConnecting={isSlackConnecting}
          isLoading={linkedAccounts.isLoading}
          onConnect={async () => handleConnect("slack", setIsSlackConnecting)}
          secondaryAction={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                disabled={isSlackInstalling}
                onClick={handleSlackInstall}
                variant="outline"
              >
                <Slack className="h-4 w-4" />
                <span className="ml-2">{slackInstallLabel}</span>
              </Button>
              <Button
                disabled={!slackAppInstalled || isSlackDisconnecting}
                onClick={handleSlackDisconnect}
                variant="destructive"
              >
                <Slack className="h-4 w-4" />
                <span className="ml-2">
                  {isSlackDisconnecting
                    ? "Disconnecting Slack app..."
                    : "Disconnect Slack app"}
                </span>
              </Button>
            </div>
          }
          title="Slack"
        />
        <ConnectionCard
          buttonIcon={<Link2 className="h-4 w-4" />}
          buttonLabel="Connect Jira"
          connected={jiraConnected}
          description="Connect Jira to create tickets and sync metadata."
          details={jiraDetails}
          icon={<Link2 className="h-5 w-5" />}
          isConnecting={isJiraConnecting}
          isLoading={linkedAccounts.isLoading}
          onConnect={async () =>
            handleConnect("atlassian", setIsJiraConnecting)
          }
          title="Jira"
        />
        <ConnectionCard
          buttonIcon={<Github className="h-4 w-4" />}
          buttonLabel="Connect GitHub"
          connected={githubConnected}
          description="Connect GitHub to search repositories and link code."
          details={githubDetails}
          icon={<Github className="h-5 w-5" />}
          isConnecting={isGithubConnecting}
          isLoading={linkedAccounts.isLoading}
          onConnect={async () => handleConnect("github", setIsGithubConnecting)}
          title="GitHub"
        />

        {settings.data && (
          <RepositoryAccessCard
            githubConnected={githubConnected}
            onSettingsUpdated={() => settings.refetch()}
            organizationId={activeOrgId}
            settings={settings.data.settings}
          />
        )}
      </div>
    </main>
  );
}
