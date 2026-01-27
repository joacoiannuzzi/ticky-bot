import type { JiraTicket } from "@bot/types";
import { Parser } from "extended-markdown-adf-parser";
import type { Document } from "jira.js/version3/models/document";

const markdownParser = new Parser();

const hasKey = <T extends string>(
  value: object,
  key: T
): value is Record<T, unknown> => key in value;

const sanitizeAdf = (doc: Document): Document => {
  const isMark = (value: unknown): value is { type: string } =>
    typeof value === "object" &&
    value !== null &&
    hasKey(value, "type") &&
    typeof value.type === "string";

  const isDocument = (value: unknown): value is Document =>
    typeof value === "object" &&
    value !== null &&
    hasKey(value, "type") &&
    typeof value.type === "string" &&
    hasKey(value, "content") &&
    Array.isArray(value.content);

  const sanitizeNode = (node: unknown): unknown => {
    if (typeof node !== "object" || node === null) {
      return node;
    }

    if (
      hasKey(node, "type") &&
      node.type === "text" &&
      hasKey(node, "marks") &&
      Array.isArray(node.marks) &&
      node.marks.every(isMark)
    ) {
      const marks = node.marks;
      const hasCodeMark = marks.some((mark) => mark.type === "code");

      if (hasCodeMark) {
        const sanitizedMarks = marks.filter(
          (mark) => mark.type === "code" || mark.type === "link"
        );
        return {
          ...node,
          marks: sanitizedMarks,
        };
      }
    }

    if (hasKey(node, "content") && Array.isArray(node.content)) {
      return {
        ...node,
        content: node.content.map(sanitizeNode),
      };
    }

    return node;
  };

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
