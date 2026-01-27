export const parseRepoString = (
  value: string
): { owner: string; repo: string } | null => {
  const [owner, repo] = value.split("/");
  if (!(owner && repo)) {
    return null;
  }

  const trimmedOwner = owner.trim();
  const trimmedRepo = repo.trim();

  if (!(trimmedOwner && trimmedRepo)) {
    return null;
  }

  return { owner: trimmedOwner, repo: trimmedRepo };
};

export const isRepoEntry = (
  entry: { owner: string; repo: string } | null
): entry is { owner: string; repo: string } => Boolean(entry);

export const dedupeRepos = (repos: Array<{ owner: string; repo: string }>) =>
  Array.from(
    new Map(repos.map((repo) => [`${repo.owner}/${repo.repo}`, repo])).values()
  );
