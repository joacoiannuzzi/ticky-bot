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
    botToken?: string | undefined;
    appToken: string;
    signingSecret: string;
  };
  github: {
    repos?: Array<{ owner: string; repo: string }> | undefined;
    organizations?: string[] | undefined;
    token?: string | undefined;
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
    apiKey: string;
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
