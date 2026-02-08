import type { JiraTicket } from "@bot/types";
import { Parser } from "extended-markdown-adf-parser";
import type { Document } from "jira.js/version3/models/document";
import { isMatching, match, P } from "ts-pattern";

const markdownParser = new Parser();

// Pattern for ADF mark objects
const markPattern = { type: P.string } as const;

// Type guard for ADF Document
const isDocument = (value: unknown): value is Document =>
  isMatching({ type: P.string, content: P.array(), version: P.number }, value);

// Pattern for text nodes with marks that include code
const textNodeWithCodeMarkPattern = {
  type: "text" as const,
  marks: P.when(
    (marks): marks is ReadonlyArray<{ type: string }> =>
      Array.isArray(marks) &&
      marks.every((m) => isMatching(markPattern, m)) &&
      marks.some((m) => m.type === "code")
  ),
} as const;

// Pattern for nodes with content array
const nodeWithContentPattern = {
  content: P.array(),
} as const;

const sanitizeAdf = (doc: Document): Document => {
  const sanitizeNode = (node: unknown): unknown =>
    match(node)
      // Non-object values pass through unchanged
      .with(P.nullish, (n) => n)
      .with(P.string, (n) => n)
      .with(P.number, (n) => n)
      .with(P.boolean, (n) => n)
      // Text nodes with code marks: filter to only code and link marks
      .with(textNodeWithCodeMarkPattern, (textNode) => ({
        ...textNode,
        marks: textNode.marks.filter(
          (mark) => mark.type === "code" || mark.type === "link"
        ),
      }))
      // Nodes with content: recursively sanitize children
      .with(nodeWithContentPattern, (n) => ({
        ...n,
        content: n.content.map(sanitizeNode),
      }))
      // Everything else passes through unchanged
      .otherwise((n) => n);

  const sanitized = sanitizeNode(doc);
  return isDocument(sanitized) ? sanitized : doc;
};

export const buildDescription = (ticket: JiraTicket): Document => {
  const descriptionSection = ticket.description.trim()
    ? [ticket.description]
    : [];

  const acceptanceCriteriaSection =
    ticket.acceptanceCriteria.length > 0
      ? [
          `## Acceptance Criteria\n\n${ticket.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}`,
        ]
      : [];

  const technicalDetailsSection =
    ticket.technicalDetails.length > 0
      ? [
          `## Technical Details\n\n${ticket.technicalDetails.map((d) => `- ${d}`).join("\n")}`,
        ]
      : [];

  const codeReferencesSection =
    ticket.codeReferences.length > 0
      ? [
          `## Code References\n\n${ticket.codeReferences
            .map(
              (ref) =>
                `- [\`${ref.file}\`](${ref.url})${ref.description ? ` - ${ref.description}` : ""}`
            )
            .join("\n")}`,
        ]
      : [];

  const sections = [
    ...descriptionSection,
    ...acceptanceCriteriaSection,
    ...technicalDetailsSection,
    ...codeReferencesSection,
  ];

  const markdown = sections.join("\n\n");
  const adf = markdownParser.markdownToAdf(markdown);

  return sanitizeAdf(adf);
};

export const buildAdfFromMarkdown = (markdown: string): Document => {
  const adf = markdownParser.markdownToAdf(markdown);
  return sanitizeAdf(adf);
};
