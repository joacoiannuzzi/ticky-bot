import { devToolsMiddleware } from "@ai-sdk/devtools";
import { google } from "@ai-sdk/google";
import { createFileRoute } from "@tanstack/react-router";
import {
  convertToModelMessages,
  streamText,
  type UIMessage,
  wrapLanguageModel,
} from "ai";
import { ResultAsync } from "neverthrow";

const createErrorResponse = (error: unknown): Response => {
  console.error("AI API error:", error);
  return new Response(
    JSON.stringify({ error: "Failed to process AI request" }),
    {
      status: 500,
      headers: { "Content-Type": "application/json" },
    }
  );
};

export const Route = createFileRoute("/api/ai/$")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const result = await ResultAsync.fromPromise(
          (async () => {
            const { messages }: { messages: UIMessage[] } =
              await request.json();

            const model = wrapLanguageModel({
              model: google("gemini-2.5-flash"),
              middleware: devToolsMiddleware(),
            });

            const streamResult = streamText({
              model,
              messages: await convertToModelMessages(messages),
            });

            return streamResult.toUIMessageStreamResponse();
          })(),
          (error) => error
        );

        return result.match(
          (response) => response,
          (error) => createErrorResponse(error)
        );
      },
    },
  },
});
