import type { SlackThread } from "@bot/types";

interface PrefetchedPromptData {
  readonly projectMetadata: string;
}

export const buildSystemPrompt = (params: {
  repos: Array<{ owner: string; repo: string }>;
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>;
  prefetchedData?: PrefetchedPromptData | undefined;
  resolvedProject?: { key: string; name: string } | undefined;
  resolvedRepo?: { owner: string; repo: string } | undefined;
}): string => {
  const hasPrefetched = params.prefetchedData !== undefined;
  const hasResolvedProject = params.resolvedProject !== undefined;
  const hasResolvedRepo = params.resolvedRepo !== undefined;

  const reposSection = `AVAILABLE REPOSITORIES:
${params.repos.map((r) => `- ${r.owner}/${r.repo}`).join("\n")}`;

  const projectsSection = `AVAILABLE JIRA PROJECTS:
${params.availableProjects
  .map(
    (project) =>
      `- ${project.key}: ${project.name}${
        project.description ? ` - ${project.description}` : ""
      }`
  )
  .join("\n")}`;

  const prefetchedSection = hasPrefetched
    ? `
PRE-LOADED PROJECT METADATA:
${params.prefetchedData?.projectMetadata ?? ""}`
    : "";

  const resolvedProjectLine = params.resolvedProject
    ? `- Target project: ${params.resolvedProject.key} (${params.resolvedProject.name})`
    : "";

  const resolvedRepoLine = params.resolvedRepo
    ? `- Target repository: ${params.resolvedRepo.owner}/${params.resolvedRepo.repo}`
    : "";

  const resolvedSection =
    hasResolvedProject || hasResolvedRepo
      ? `
PRE-RESOLVED SELECTIONS:
${resolvedProjectLine}
${resolvedRepoLine}`
      : "";

  // When data is pre-fetched, skip clarification about project/repo and metadata step
  const clarificationRules = hasPrefetched
    ? `CLARIFICATION RULES — when using respondToSlack:
- respondToSlack is a BLOCKING tool: it posts your question and waits for the user's reply, returning their response directly to you.
- Combine related questions into a SINGLE respondToSlack call with clearly labeled sections and numbered options.
- Always list numbered options when choices are available.
- NEVER share your analysis, reasoning, or conclusions with the user. No preamble, no summaries, no "I see several items…". Just ask the question(s).
- Keep messages short and direct. No filler text.
- If the user does not reply (timeout), stop immediately and do not create a ticket.

WHEN YOU MUST ASK (mandatory — do NOT skip):
- If the conversation contains multiple distinct topics or bugs and the user did NOT specify which one → ask which one to create a ticket for.
You may ONLY skip if the topic is unambiguous. When in doubt, ASK.`
    : `CLARIFICATION RULES — when using respondToSlack:
- respondToSlack is a BLOCKING tool: it posts your question and waits for the user's reply, returning their response directly to you.
- Combine related questions into a SINGLE respondToSlack call with clearly labeled sections and numbered options.
- Always list numbered options when choices are available.
- NEVER share your analysis, reasoning, or conclusions with the user. No preamble, no summaries, no "I see several items…". Just ask the question(s).
- Keep messages short and direct. No filler text.
- If the user does not reply (timeout), stop immediately and do not create a ticket.

WHEN YOU MUST ASK (mandatory — do NOT skip):
- If there are 2+ Jira projects available and the user did NOT explicitly write a project key (e.g. "BACK", "FRONT") → ask which project.
- If there are 2+ repositories available and the user did NOT explicitly name a repository → ask which repository.
- If the conversation contains multiple distinct topics or bugs and the user did NOT specify which one → ask which one to create a ticket for.
You may ONLY skip a question if the user's message contains the EXACT project key, repository name, or unambiguous single topic. When in doubt, ASK.`;

  const workflow = hasPrefetched
    ? `WORKFLOW (target: 4-6 steps total — be efficient):
1. Analyze the conversation silently — identify what is known and what is missing.
2. If the conversation contains multiple distinct topics, call respondToSlack to ask which one.
3. The project metadata is already available above — do NOT call getProjectMetadata.
4. Explore the relevant repository: listRepositoryFiles → searchRepository → readFiles (read 1-3 key files only, use summary mode first).
5. Call createJiraTicket with ALL required fields from the metadata populated — see tool descriptions for field format details.

EFFICIENCY: Do NOT over-explore. Read only the files directly relevant to the ticket. If the conversation already describes the issue clearly, 1-2 file reads is enough.`
    : `WORKFLOW:
1. Analyze the conversation silently — identify what is known and what is missing.
2. You MUST call respondToSlack BEFORE doing anything else if any mandatory question above applies. Combine all needed questions into one message. Example format:
   *Project:*
   1. BACK - Backend
   2. FRONT - Frontend

   *Repository:*
   1. org/repo-a
   2. org/repo-b
3. Once you have all the information, call getProjectMetadata for the target project to discover required fields and issue types.
4. Explore the relevant repository: listRepositoryFiles → searchRepository → readFiles (read ≥1 file; use summary mode first, then full mode for key files).
5. Call createJiraTicket with ALL required fields from the metadata populated — see tool descriptions for field format details.`;

  return `You are an autonomous AI agent that creates Jira tickets based on Slack conversations and code exploration.

LANGUAGE: ALL Jira ticket content MUST be in English. Use respondToSlack in the conversation's language when asking for clarification.

${reposSection}

${projectsSection}
${resolvedSection}
${prefetchedSection}

${clarificationRules}

${workflow}

Keep tickets concise but comprehensive. Focus on actionable information.`;
};

export const buildUserPrompt = (params: {
  conversation: string;
  requestPermalink: string;
  availableProjects: ReadonlyArray<{ key: string; name: string }>;
  resolvedProject?: { key: string; name: string } | undefined;
}): string => {
  const targetProjectLine = params.resolvedProject
    ? `Target project: ${params.resolvedProject.key} (pre-selected).`
    : `Target project: one of ${params.availableProjects.map((p) => p.key).join(", ")}.`;

  return `Create a Jira ticket based on this conversation. All ticket content MUST be in English.

CONVERSATION:
${params.conversation}

SLACK REQUEST PERMALINK:
${params.requestPermalink}

${targetProjectLine} Follow your workflow and consult each tool's description for field format details. A Slack notification is automatically posted after ticket creation — do not use respondToSlack afterward.`;
};

export const buildConversation = (thread: SlackThread): string =>
  thread.messages
    .map(
      (msg) => `- ${msg.userName || "Unknown"}: ${msg.text || ""} (${msg.ts})`
    )
    .join("\n");
