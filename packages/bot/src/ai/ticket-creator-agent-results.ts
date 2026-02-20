const TICKET_KEY_PATTERN = /\b([A-Z]+-\d+)\b/;
const TICKET_KEY_PATTERN_GLOBAL = /\b([A-Z]+-\d+)\b/g;
const TICKET_URL_PATTERN = /https?:\/\/[^\s]+(?:browse|issues)\/([A-Z]+-\d+)/i;

interface JiraTicketToolResult {
  success: boolean;
  ticketKeys: readonly string[];
  ticketKey?: string | undefined;
  ticketId?: string | undefined;
  ticketUrl?: string | undefined;
  error?: string | undefined;
}

export const extractTicketResultFromText = (
  text: string
): JiraTicketToolResult | null => {
  const allMatches = [...text.matchAll(TICKET_KEY_PATTERN_GLOBAL)];
  const ticketKeys = [
    ...new Set(
      allMatches.map((m) => m[1]).filter((k): k is string => k !== undefined)
    ),
  ];
  const urlMatch = text.match(TICKET_URL_PATTERN);

  if (ticketKeys.length > 0) {
    const primaryKey = ticketKeys[0];
    console.log(
      `   ✅ Found ticket key(s) in response: ${ticketKeys.join(", ")}`
    );

    const ticketUrl = urlMatch ? urlMatch[0] : `Created ticket ${primaryKey}`;

    return {
      success: true,
      ticketKeys,
      ticketKey: primaryKey,
      ticketId: primaryKey,
      ticketUrl,
    };
  }

  return null;
};

export const hasClarificationRequest = (text: string): boolean =>
  !TICKET_KEY_PATTERN.test(text) &&
  (text.includes("respondToSlack") ||
    text.includes("asked for clarification") ||
    text.includes("timed out") ||
    text.includes("did not reply"));
