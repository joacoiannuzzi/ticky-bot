const TICKET_KEY_PATTERN = /\b([A-Z]+-\d+)\b/;
const TICKET_URL_PATTERN = /https?:\/\/[^\s]+(?:browse|issues)\/([A-Z]+-\d+)/i;

interface JiraTicketToolResult {
  success: boolean;
  ticketKey?: string | undefined;
  ticketId?: string | undefined;
  ticketUrl?: string | undefined;
  error?: string | undefined;
}

export const extractTicketResultFromText = (
  text: string
): JiraTicketToolResult | null => {
  const ticketKeyMatch = text.match(TICKET_KEY_PATTERN);
  const urlMatch = text.match(TICKET_URL_PATTERN);

  if (ticketKeyMatch) {
    const ticketKey = ticketKeyMatch[1];
    console.log(`   ✅ Found ticket key in response: ${ticketKey}`);

    const ticketUrl = urlMatch ? urlMatch[0] : `Created ticket ${ticketKey}`;

    return {
      success: true,
      ticketKey,
      ticketId: ticketKey,
      ticketUrl,
    };
  }

  return null;
};

export const hasClarificationRequest = (text: string): boolean =>
  (text.includes("respondToSlack") ||
    text.includes("asked for clarification")) &&
  !TICKET_KEY_PATTERN.test(text);
