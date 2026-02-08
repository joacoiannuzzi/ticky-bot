import type { BotContext } from "@bot/bot/state";
import { createGitHubClient } from "@bot/github/client";
import { getOrganizationRepositories } from "@bot/github/repository";
import type { BotConfig } from "@bot/types";

export const buildDefaultRepos = (
  githubConfig: BotConfig["github"]
): Array<{ owner: string; repo: string }> => {
  if (githubConfig.repos && githubConfig.repos.length > 0) {
    return [...githubConfig.repos];
  }

  return [];
};

export const initializeOrganizations = async (
  bot: BotContext
): Promise<BotContext> => {
  const organizations = bot.config.github.organizations ?? [];
  if (organizations.length === 0) {
    return bot;
  }

  if (!bot.config.github.token) {
    console.log("⚠️  GitHub orgs configured but no GITHUB_TOKEN found.");
    return bot;
  }

  console.log("🔧 Fetching repositories for configured GitHub orgs...");

  const octokit = createGitHubClient(bot.config.github.token);
  const orgRepos = await Promise.all(
    organizations.map(async (org) => {
      const result = await getOrganizationRepositories(octokit, org);
      if (result.isErr()) {
        console.error(`   ⚠️  Failed to fetch repos for ${org}:`, result.error);
        return [];
      }
      return result.value;
    })
  );

  const reposFromOrgs = orgRepos.flat();
  const mergedRepos = [...bot.defaultRepos, ...reposFromOrgs];
  const uniqueRepos = Array.from(
    new Map(
      mergedRepos.map((repo) => [`${repo.owner}/${repo.repo}`, repo])
    ).values()
  );

  if (uniqueRepos.length === 0) {
    return bot;
  }

  console.log(`   ✅ Loaded ${uniqueRepos.length} repositories from orgs`);

  return {
    ...bot,
    defaultRepos: uniqueRepos,
  };
};
