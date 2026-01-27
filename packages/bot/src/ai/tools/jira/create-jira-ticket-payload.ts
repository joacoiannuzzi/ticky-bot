import type { JiraTicket } from "@bot/types";

interface TicketInput {
  title: string;
  description: string;
  type: string;
  priority?: "Highest" | "High" | "Medium" | "Low" | "Lowest" | undefined;
  labels?: string[] | undefined;
  acceptanceCriteria?: string[] | undefined;
  technicalDetails?: string[] | undefined;
  codeReferences?:
    | Array<{
        file: string;
        url: string;
        description?: string | undefined;
      }>
    | undefined;
  components?: string[] | undefined;
  customFields?: Record<string, unknown> | undefined;
}

export const buildTicketFromInput = (input: TicketInput): JiraTicket => ({
  title: input.title,
  description: input.description,
  type: input.type,
  priority: input.priority || "Medium",
  labels: input.labels || [],
  acceptanceCriteria: input.acceptanceCriteria || [],
  technicalDetails: input.technicalDetails || [],
  codeReferences: (input.codeReferences || []).map((ref) => ({
    file: ref.file,
    url: ref.url,
    description: ref.description || "",
  })),
  ...(input.components && { components: input.components }),
  ...(input.customFields && { customFields: input.customFields }),
});

const normalizeSiteUrl = (siteUrl: string): string =>
  siteUrl.endsWith("/") ? siteUrl.slice(0, -1) : siteUrl;

export const buildBrowseUrl = (
  issueSelf: string,
  issueKey: string,
  siteUrl?: string
): string => {
  if (siteUrl) {
    return `${normalizeSiteUrl(siteUrl)}/browse/${issueKey}`;
  }

  const selfUrl = new URL(issueSelf);
  return `${selfUrl.protocol}//${selfUrl.host}/browse/${issueKey}`;
};
