/**
 * Help Workflow
 * Handles help message generation and display
 */

/**
 * Get help message
 */
export function getHelpMessage(): string {
  return `
🤖 *Ticky Bot Help*

I can create Jira tickets from Slack conversations!

*How to use:*
1. Discuss an issue or feature in a thread
2. Include GitHub links if relevant (files, PRs, issues)
3. Mention me with "@bot create ticket"

*Examples:*
• "@bot create ticket" - Creates a ticket from the conversation
• "@bot create bug ticket" - Creates a bug ticket
• "@bot create feature ticket" - Creates a story ticket

*What I analyze:*
• Your conversation context
• GitHub code references
• PR changes
• Issue descriptions

*What I create:*
• Clear, actionable title
• Detailed description
• Acceptance criteria
• Technical details
• Code references
• Appropriate priority and labels

*Tips:*
• Be specific about the problem or feature
• Include error messages for bugs
• Link to relevant code files
• Mention priority if urgent
    `.trim();
}
