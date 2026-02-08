import { getOrganizationRepositories } from "@bot/github/repository";
import type { Octokit } from "@octokit/rest";
import type { BotContext } from "../state";
import {
  dedupeRepos,
  isRepoEntry,
  parseRepoString,
} from "./ticket-creation-repos";

export const loadRepositoriesForRequest = async (params: {
  bot: BotContext;
  teamId: string;
  githubClient: Octokit;
  updateStatus: (text: string) => Promise<void>;
}): Promise<Array<{ owner: string; repo: string }>> => {
  const repoSettings = await params.bot.db.getOrgSettings(params.teamId);
  const allowedRepos = repoSettings?.allowedRepos ?? [];
  const allowedOrgs = repoSettings?.allowedOrgs ?? [];

  await params.updateStatus(
    ":hourglass_flowing_sand: Loading GitHub repositories..."
  );

  console.log(
    `🔧 Fetching repositories for ${allowedOrgs.length} allowed GitHub orgs...`
  );

  const orgRepoResults = await Promise.all(
    allowedOrgs.map(async (org) => {
      const result = await getOrganizationRepositories(
        params.githubClient,
        org
      );
      if (result.isErr()) {
        console.error(`   ⚠️  Failed to fetch repos for ${org}:`, result.error);
        return [];
      }
      return result.value;
    })
  );

  const reposFromOrgs = orgRepoResults.flat();
  const reposFromSettings = allowedRepos
    .map(parseRepoString)
    .filter(isRepoEntry);

  return dedupeRepos([
    ...params.bot.defaultRepos,
    ...reposFromSettings,
    ...reposFromOrgs,
  ]);
};
