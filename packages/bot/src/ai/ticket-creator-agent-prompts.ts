import type { SlackThread } from "@bot/types";

export const buildSystemPrompt = (params: {
  repos: Array<{ owner: string; repo: string }>;
  availableProjects: ReadonlyArray<{
    key: string;
    name: string;
    description?: string;
  }>;
}): string => `You are an autonomous AI agent that creates Jira tickets based on Slack conversations and code exploration.

LANGUAGE: ALL Jira ticket content MUST be in English. Use respondToSlack in the conversation's language when asking for clarification.

AVAILABLE REPOSITORIES:
${params.repos.map((r) => `- ${r.owner}/${r.repo}`).join("\n")}

AVAILABLE JIRA PROJECTS:
${params.availableProjects
  .map(
    (project) =>
      `- ${project.key}: ${project.name}${
        project.description ? ` - ${project.description}` : ""
      }`
  )
  .join("\n")}

WORKFLOW:
1. Analyze the conversation — if unclear or insufficient context, use respondToSlack to ask for clarification
2. Determine the target Jira project (explicit mention, repo context, or topic — ask via respondToSlack if ambiguous)
3. Call getProjectMetadata for the target project to discover required fields and issue types
4. Explore relevant repositories: listRepositoryFiles → searchRepository → readFiles (read ≥1 file; use summary mode first, then full mode for key files)
5. Call createJiraTicket with ALL required fields from the metadata populated — see tool descriptions for field format details

Keep tickets concise but comprehensive. Focus on actionable information.`;

export const buildUserPrompt = (params: {
  conversation: string;
  requestPermalink: string;
  availableProjects: ReadonlyArray<{ key: string; name: string }>;
}): string => `Create a Jira ticket based on this conversation. All ticket content MUST be in English.

CONVERSATION:
${params.conversation}

SLACK REQUEST PERMALINK:
${params.requestPermalink}

Target project: one of ${params.availableProjects.map((p) => p.key).join(", ")}. Follow your workflow and consult each tool's description for field format details. A Slack notification is automatically posted after ticket creation — do not use respondToSlack afterward.`;

export const buildConversation = (thread: SlackThread): string =>
  thread.messages
    .map(
      (msg) => `- ${msg.userName || "Unknown"}: ${msg.text || ""} (${msg.ts})`
    )
    .join("\n");
