import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Github, Link2, Settings, Slack } from "lucide-react";
import { Suspense, useMemo } from "react";
import { toast } from "sonner";
import { CardSkeleton } from "@/components/card-skeleton";
import { IntegrationCard } from "@/components/integration-card";
import Loader from "@/components/loader";
import { OrgAISettingsCard } from "@/components/org-ai-settings";
import { GitHubRepositoryAccess } from "@/components/repository-access-card";
import { Button } from "@/components/ui/button";
import { getActiveMember } from "@/functions/get-active-member";
import { authClient } from "@/lib/auth-client";
import { sessionQueryOptions } from "@/lib/auth-query-options";
import {
  buildGithubDetails,
  buildJiraDetails,
  buildSlackOrgDetails,
  getSlackInstallLabel,
  normalizeAccounts,
} from "@/utils/config-helpers";
import { orpc } from "@/utils/orpc";

type ApiKeyProvider = "jira" | "github" | "slack";
type ApiKeySource = "database" | "env" | "none";

const isApiKeySource = (value: unknown): value is ApiKeySource =>
  value === "database" || value === "env" || value === "none";

export const Route = createFileRoute("/app/_sidebar/organization/config")({
  loader: () => getActiveMember(),
  component: OrganizationConfigPage,
});

function OrgConfigContent({
  organizationId,
}: {
  readonly organizationId: string;
}) {
  const session = useSuspenseQuery(sessionQueryOptions());

  const settings = useSuspenseQuery(
    orpc.organization.getSettings.queryOptions({
      input: { organizationId },
    })
  );

  const linkedAccounts = useQuery({
    queryKey: ["auth-accounts"],
    queryFn: () => authClient.listAccounts(),
  });

  const apiKeysQuery = useSuspenseQuery(
    orpc.organization.getApiKeys.queryOptions({
      input: { organizationId },
    })
  );

  const availableOAuthProviders = useSuspenseQuery(
    orpc.organization.getAvailableOAuthProviders.queryOptions()
  );

  const oauthEnabled = availableOAuthProviders.data;

  const apiKeyStatus = useMemo((): Record<
    ApiKeyProvider,
    { configured: boolean; source: ApiKeySource }
  > => {
    const data = apiKeysQuery.data;
    const findStatus = (
      provider: ApiKeyProvider
    ): { configured: boolean; source: ApiKeySource } => {
      const entry = data.find((k) => k.provider === provider && k.configured);
      if (!entry) {
        return { configured: false, source: "none" as const };
      }
      const source = isApiKeySource(entry.source) ? entry.source : "database";
      return { configured: true, source };
    };

    return {
      jira: findStatus("jira"),
      github: findStatus("github"),
      slack: findStatus("slack"),
    };
  }, [apiKeysQuery.data]);

  const jiraConnectMutation = useMutation({
    mutationFn: () =>
      authClient.linkSocial({
        provider: "atlassian",
        callbackURL: window.location.href,
      }),
    onError: (error) => {
      toast.error(`Failed to start connection: ${error.message}`);
    },
  });

  const jiraDisconnectMutation = useMutation({
    mutationFn: () => authClient.unlinkAccount({ providerId: "atlassian" }),
    onSuccess: () => {
      toast.success("Account disconnected successfully");
      linkedAccounts.refetch();
    },
    onError: (error) => {
      toast.error(`Failed to disconnect account: ${error.message}`);
    },
  });

  const githubConnectMutation = useMutation({
    mutationFn: () =>
      authClient.linkSocial({
        provider: "github",
        callbackURL: window.location.href,
      }),
    onError: (error) => {
      toast.error(`Failed to start connection: ${error.message}`);
    },
  });

  const githubDisconnectMutation = useMutation({
    mutationFn: () => authClient.unlinkAccount({ providerId: "github" }),
    onSuccess: () => {
      toast.success("Account disconnected successfully");
      linkedAccounts.refetch();
      settings.refetch();
    },
    onError: (error) => {
      toast.error(`Failed to disconnect account: ${error.message}`);
    },
  });

  const slackInstallMutation = useMutation(
    orpc.botInstaller.install.mutationOptions({
      onSuccess: (result) => {
        if (result?.redirectUrl) {
          window.location.href = result.redirectUrl;
        }
      },
      onError: (error) => {
        toast.error(`Failed to start Slack installation: ${error.message}`);
      },
    })
  );

  const slackDisconnectMutation = useMutation(
    orpc.botInstaller.disconnect.mutationOptions({
      onError: (error) => {
        toast.error(`Failed to disconnect Slack: ${error.message}`);
      },
    })
  );

  const organization = settings.data.organization;
  const userEmail = session.data?.user?.email;
  const accounts = normalizeAccounts(linkedAccounts.data);
  const providerIds = new Set(accounts.map((account) => account.providerId));
  const slackAppInstalled = Boolean(organization?.slackTeamId);
  const jiraAccount = accounts.find(
    (account) => account.providerId === "atlassian"
  );
  const githubAccount = accounts.find(
    (account) => account.providerId === "github"
  );
  const jiraConnected = providerIds.has("atlassian");
  const githubConnected = providerIds.has("github");

  const slackDetails = buildSlackOrgDetails({
    organization: organization ?? null,
  });
  const slackInstallLabel = getSlackInstallLabel(
    slackInstallMutation.isPending,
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
    <>
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Organization Settings</h1>
        <p className="text-muted-foreground">
          Manage your organization's Ticky Bot integration settings
        </p>
      </div>

      <div className="grid gap-6">
        <IntegrationCard
          apiKeyConfigured={apiKeyStatus.slack.configured}
          apiKeySource={apiKeyStatus.slack.source}
          description="Install the Slack bot for workspace automation and manage API credentials."
          icon={<Slack className="h-5 w-5" />}
          isOAuthConnecting={false}
          isOAuthDisconnecting={false}
          isOAuthLoading={false}
          oauthButtonIcon={<Slack className="h-4 w-4" />}
          oauthButtonLabel="Connect Slack"
          oauthConnected={false}
          oauthDetails={slackDetails}
          oauthEnabled={false}
          oauthSecondaryAction={
            oauthEnabled.slack ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  disabled={
                    slackInstallMutation.isPending ||
                    apiKeyStatus.slack.configured
                  }
                  onClick={() =>
                    slackInstallMutation.mutate({
                      organizationId,
                    })
                  }
                  variant="outline"
                >
                  <Slack className="h-4 w-4" />
                  <span className="ml-2">{slackInstallLabel}</span>
                </Button>
                <Button
                  disabled={
                    !slackAppInstalled || slackDisconnectMutation.isPending
                  }
                  onClick={() =>
                    slackDisconnectMutation.mutate({
                      organizationId,
                    })
                  }
                  variant="destructive"
                >
                  <Slack className="h-4 w-4" />
                  <span className="ml-2">
                    {slackDisconnectMutation.isPending
                      ? "Disconnecting..."
                      : "Disconnect App"}
                  </span>
                </Button>
              </div>
            ) : null
          }
          onApiKeyUpdate={() => apiKeysQuery.refetch()}
          onOAuthConnect={() => Promise.resolve()}
          onOAuthDisconnect={() => Promise.resolve()}
          organizationId={organizationId}
          provider="slack"
          title="Slack"
        />

        <IntegrationCard
          apiKeyConfigured={apiKeyStatus.jira.configured}
          apiKeySource={apiKeyStatus.jira.source}
          description="Connect Jira to create tickets and sync metadata."
          icon={<Link2 className="h-5 w-5" />}
          isOAuthConnecting={jiraConnectMutation.isPending}
          isOAuthDisconnecting={jiraDisconnectMutation.isPending}
          isOAuthLoading={linkedAccounts.isLoading}
          oauthButtonIcon={<Link2 className="h-4 w-4" />}
          oauthButtonLabel="Connect Jira"
          oauthConnected={jiraConnected}
          oauthDetails={jiraDetails}
          oauthEnabled={oauthEnabled.atlassian}
          onApiKeyUpdate={() => apiKeysQuery.refetch()}
          onOAuthConnect={async () => {
            await jiraConnectMutation.mutateAsync();
          }}
          onOAuthDisconnect={async () => {
            await jiraDisconnectMutation.mutateAsync();
          }}
          organizationId={organizationId}
          provider="jira"
          title="Jira"
        />

        <IntegrationCard
          apiKeyConfigured={apiKeyStatus.github.configured}
          apiKeySource={apiKeyStatus.github.source}
          description="Connect GitHub to search repositories and link code."
          icon={<Github className="h-5 w-5" />}
          isOAuthConnecting={githubConnectMutation.isPending}
          isOAuthDisconnecting={githubDisconnectMutation.isPending}
          isOAuthLoading={linkedAccounts.isLoading}
          oauthButtonIcon={<Github className="h-4 w-4" />}
          oauthButtonLabel="Connect GitHub"
          oauthConnected={githubConnected}
          oauthDetails={githubDetails}
          oauthEnabled={oauthEnabled.github}
          onApiKeyUpdate={() => apiKeysQuery.refetch()}
          onOAuthConnect={async () => {
            await githubConnectMutation.mutateAsync();
          }}
          onOAuthDisconnect={async () => {
            await githubDisconnectMutation.mutateAsync();
          }}
          organizationId={organizationId}
          provider="github"
          title="GitHub"
        >
          <GitHubRepositoryAccess
            envOrgs={settings.data.envGithubOrgs ?? []}
            envRepos={settings.data.envGithubRepos ?? []}
            githubConnected={githubConnected || apiKeyStatus.github.configured}
            onSettingsUpdated={() => settings.refetch()}
            organizationId={organizationId}
            settings={settings.data.settings ?? null}
          />
        </IntegrationCard>

        <Suspense fallback={<CardSkeleton />}>
          <OrgAISettingsCard organizationId={organizationId} />
        </Suspense>
      </div>
    </>
  );
}

function OrganizationConfigPage() {
  const activeMember = Route.useLoaderData();
  const activeOrgId = activeMember?.organizationId ?? null;
  const memberRole = activeMember?.role;
  const isOrgAdmin = memberRole === "owner" || memberRole === "admin";

  if (!isOrgAdmin) {
    return (
      <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
        <div className="flex flex-col items-center justify-center py-12">
          <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
          <h2 className="mb-2 font-semibold text-lg">Access Denied</h2>
          <p className="text-center text-muted-foreground">
            Only organization owners and admins can access configuration
            settings.
          </p>
        </div>
      </main>
    );
  }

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

  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <Suspense fallback={<Loader className="pt-4" size="sm" />}>
        <OrgConfigContent organizationId={activeOrgId} />
      </Suspense>
    </main>
  );
}
