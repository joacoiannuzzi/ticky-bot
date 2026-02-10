/**
 * Shared TypeScript types for Ticky Bot
 */

// ============================================================================
// GitHub Types
// ============================================================================

export interface SearchResult {
  path: string;
  content: string;
  size: number;
  url: string;
  sha?: string;
}

// ============================================================================
// Slack Types
// ============================================================================

export interface SlackMessage {
  type: string;
  user: string;
  userName?: string | undefined;
  text: string;
  ts: string;
  thread_ts?: string | undefined;
}

export interface SlackThread {
  messages: SlackMessage[];
  channel: string;
  threadTs: string;
  requestPermalink?: string | undefined;
}

// ============================================================================
// Jira Types
// ============================================================================

export interface JiraTicket {
  title: string;
  description: string; // Markdown string
  type: string; // Dynamic - fetched from Jira project at runtime
  priority: "Highest" | "High" | "Medium" | "Low" | "Lowest";
  labels: string[];
  components?: string[]; // Component names
  acceptanceCriteria: string[]; // Array of markdown strings
  technicalDetails: string[]; // Array of markdown strings
  codeReferences: CodeReference[];
  assignee?: string;
  epic?: string;
  storyPoints?: number;
  customFields?: Record<string, unknown>; // Dynamic custom fields from project metadata
}

interface CodeReference {
  file: string;
  url: string;
  lineNumbers?: string;
  description?: string;
}

export interface JiraIssue {
  key: string;
  id: string;
  self: string;
}

// ============================================================================
// Bot Configuration
// ============================================================================

export interface BotConfig {
  slack: {
    appToken?: string | undefined;
    botToken?: string | undefined;
    signingSecret?: string | undefined;
  };
  github: {
    token?: string | undefined;
    allowedOrgs?: readonly string[] | undefined;
    allowedRepos?: readonly string[] | undefined;
  };
  jira: {
    basic?:
      | {
          host: string;
          email: string;
          apiToken: string;
        }
      | undefined;
  };
  ai: {
    provider: "openrouter" | "openai";
    apiKey?: string | undefined;
    model?: string | undefined;
  };
  webUrl?: string | undefined;
  // Kept for backwards compatibility with existing OAuth flow during migration
  security?:
    | {
        encryptionKey: string;
      }
    | undefined;
}
