export interface ProviderAccount {
  providerId: string;
  accountId?: string;
  scopes?: string[];
}

export interface DetailItem {
  label: string;
  value: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const normalizeAccounts = (accounts: unknown): ProviderAccount[] => {
  if (isRecord(accounts) && "data" in accounts) {
    const data = accounts.data;
    if (Array.isArray(data)) {
      return data.filter((account): account is ProviderAccount => {
        if (typeof account !== "object" || account === null) {
          return false;
        }

        return (
          "providerId" in account && typeof account.providerId === "string"
        );
      });
    }
  }

  return [];
};

const buildDetails = (...items: Array<DetailItem | null>) =>
  items.filter((item): item is DetailItem => item !== null);

export const buildSlackUserDetails = (params: {
  userEmail: string | undefined;
  account: ProviderAccount | undefined;
}) =>
  buildDetails(
    params.userEmail
      ? { label: "Account email", value: params.userEmail }
      : null,
    params.account?.accountId
      ? { label: "Slack user ID", value: params.account.accountId }
      : null,
    params.account?.scopes?.length
      ? { label: "Slack scopes", value: params.account.scopes.join(", ") }
      : null
  );

export const buildSlackOrgDetails = (params: {
  organization: {
    slackTeamId: string | null;
    slackTeamName: string | null;
    slackBotUserId?: string | null;
  } | null;
}) =>
  buildDetails(
    params.organization?.slackTeamName
      ? { label: "Workspace", value: params.organization.slackTeamName }
      : null,
    params.organization?.slackTeamId
      ? { label: "Workspace ID", value: params.organization.slackTeamId }
      : null,
    params.organization?.slackBotUserId
      ? { label: "Bot user ID", value: params.organization.slackBotUserId }
      : null
  );

export const buildJiraDetails = (params: {
  userEmail: string | undefined;
  account: ProviderAccount | undefined;
}) =>
  buildDetails(
    params.userEmail
      ? { label: "Account email", value: params.userEmail }
      : null,
    params.account?.accountId
      ? { label: "Atlassian account ID", value: params.account.accountId }
      : null,
    params.account?.scopes?.length
      ? { label: "Jira scopes", value: params.account.scopes.join(", ") }
      : null
  );

export const buildGithubDetails = (params: {
  userEmail: string | undefined;
  account: ProviderAccount | undefined;
}) =>
  buildDetails(
    params.userEmail
      ? { label: "Account email", value: params.userEmail }
      : null,
    params.account?.accountId
      ? { label: "GitHub user ID", value: params.account.accountId }
      : null,
    params.account?.scopes?.length
      ? { label: "GitHub scopes", value: params.account.scopes.join(", ") }
      : null
  );

export const getSlackInstallLabel = (
  isInstalling: boolean,
  isInstalled: boolean
): string => {
  if (isInstalling) {
    return "Installing Slack app...";
  }
  if (isInstalled) {
    return "Reinstall Slack app";
  }
  return "Install Slack app";
};
