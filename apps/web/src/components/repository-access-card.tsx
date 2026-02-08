import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { MultiSelectSection } from "./multi-select-section";

export interface RepositorySettings {
  allowedOrgs: string[];
  allowedRepos: string[];
}

export interface GitHubRepositoryAccessProps {
  organizationId: string;
  githubConnected: boolean;
  settings: RepositorySettings | null;
  onSettingsUpdated: () => void;
}

const getSelectLabel = (
  connected: boolean,
  count: number,
  entityLabel: string
): string => {
  if (!connected) {
    return `Connect GitHub to load ${entityLabel}`;
  }

  if (count > 0) {
    return `${count} ${entityLabel} selected`;
  }

  return `Select ${entityLabel}`;
};

export function GitHubRepositoryAccess({
  organizationId,
  githubConnected,
  settings,
  onSettingsUpdated,
}: GitHubRepositoryAccessProps) {
  const [allowedOrgs, setAllowedOrgs] = useState<string[]>(
    settings?.allowedOrgs ?? []
  );
  const [allowedRepos, setAllowedRepos] = useState<string[]>(
    settings?.allowedRepos ?? []
  );
  const [orgsOpen, setOrgsOpen] = useState(false);
  const [reposOpen, setReposOpen] = useState(false);

  // Sync state when settings prop changes
  useEffect(() => {
    setAllowedOrgs(settings?.allowedOrgs ?? []);
    setAllowedRepos(settings?.allowedRepos ?? []);
  }, [settings]);

  const settingsData = settings ?? { allowedOrgs: [], allowedRepos: [] };

  const updateSettingsMutation = useMutation(
    orpc.organization.updateSettings.mutationOptions({
      onSuccess: () => {
        onSettingsUpdated();
        toast.success("Repository access updated");
      },
      onError: (error) => {
        toast.error(
          getErrorMessage(error, "Failed to update repository access")
        );
      },
    })
  );

  const githubOrgsQuery = useQuery({
    ...orpc.organization.getGithubOrganizations.queryOptions({
      input: { organizationId },
    }),
    enabled: githubConnected,
  });

  const githubReposQuery = useQuery({
    ...orpc.organization.getGithubRepositories.queryOptions({
      input: { organizationId },
    }),
    enabled: githubConnected,
  });

  const toggleOrg = (value: string) => {
    setAllowedOrgs((previous) =>
      previous.includes(value)
        ? previous.filter((org) => org !== value)
        : [...previous, value]
    );
  };

  const toggleRepo = (value: string) => {
    setAllowedRepos((previous) =>
      previous.includes(value)
        ? previous.filter((repo) => repo !== value)
        : [...previous, value]
    );
  };

  const removeOrg = (value: string) => {
    setAllowedOrgs((previous) => previous.filter((org) => org !== value));
  };

  const removeRepo = (value: string) => {
    setAllowedRepos((previous) => previous.filter((repo) => repo !== value));
  };

  const orgOptions = Array.from(
    new Set([...(githubOrgsQuery.data ?? []), ...allowedOrgs])
  ).toSorted((a, b) => a.localeCompare(b));
  const repoOptions = Array.from(
    new Set([...(githubReposQuery.data ?? []), ...allowedRepos])
  ).toSorted((a, b) => a.localeCompare(b));

  const orgSelectLabel = getSelectLabel(
    githubConnected,
    allowedOrgs.length,
    "organizations"
  );
  const repoSelectLabel = getSelectLabel(
    githubConnected,
    allowedRepos.length,
    "repositories"
  );

  const sortValues = (values: readonly string[]) =>
    values.toSorted((a, b) => a.localeCompare(b));

  const hasRepositoryChanges =
    JSON.stringify(sortValues(allowedOrgs)) !==
      JSON.stringify(sortValues(settingsData.allowedOrgs)) ||
    JSON.stringify(sortValues(allowedRepos)) !==
      JSON.stringify(sortValues(settingsData.allowedRepos));

  const handleRepositorySave = (event?: React.FormEvent) => {
    event?.preventDefault();

    updateSettingsMutation.mutate({
      organizationId,
      allowedOrgs: sortValues(allowedOrgs),
      allowedRepos: sortValues(allowedRepos),
    });
  };

  return (
    <form className="space-y-4" onSubmit={handleRepositorySave}>
      <div className="space-y-3">
        <h4 className="font-medium text-sm">Repository Access</h4>
        <p className="text-muted-foreground text-xs">
          Configure which GitHub organizations and repositories the bot can
          access
        </p>
      </div>

      <div className="space-y-4">
        <MultiSelectSection
          disabled={!githubConnected || githubOrgsQuery.isLoading}
          emptyLabel="No organizations found."
          error={githubConnected && githubOrgsQuery.isError}
          errorLabel="Failed to load GitHub organizations."
          items={allowedOrgs}
          label="Allowed Organizations"
          loading={githubOrgsQuery.isLoading}
          loadingLabel="Loading organizations..."
          onOpenChange={setOrgsOpen}
          onRemove={removeOrg}
          onToggle={toggleOrg}
          open={orgsOpen}
          options={orgOptions}
          searchPlaceholder="Search organizations..."
          selectLabel={orgSelectLabel}
        />
        <MultiSelectSection
          disabled={!githubConnected || githubReposQuery.isLoading}
          emptyLabel="No repositories found."
          error={githubConnected && githubReposQuery.isError}
          errorLabel="Failed to load GitHub repositories."
          items={allowedRepos}
          label="Allowed Repositories"
          loading={githubReposQuery.isLoading}
          loadingLabel="Loading repositories..."
          onOpenChange={setReposOpen}
          onRemove={removeRepo}
          onToggle={toggleRepo}
          open={reposOpen}
          options={repoOptions}
          searchPlaceholder="Search repositories..."
          selectLabel={repoSelectLabel}
        />
      </div>

      <div className="flex justify-end">
        <Button
          disabled={!hasRepositoryChanges || updateSettingsMutation.isPending}
          size="sm"
          type="submit"
        >
          {updateSettingsMutation.isPending ? "Saving..." : "Save access rules"}
        </Button>
      </div>
    </form>
  );
}
