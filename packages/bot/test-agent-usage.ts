/**
 * Quick test: does ToolLoopAgent return token usage from OpenRouter?
 * Run: bun packages/bot/test-agent-usage.ts
 */

import { devToolsMiddleware } from "@ai-sdk/devtools";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  asSchema,
  stepCountIs,
  ToolLoopAgent,
  tool,
  wrapLanguageModel,
} from "ai";
import { z } from "zod";

const apiKey = process.env.OPENROUTER_API_KEY ?? process.env.AI_API_KEY;
if (!apiKey) {
  console.error("Set OPENROUTER_API_KEY or AI_API_KEY in .env");
  process.exit(1);
}

const modelId = process.env.AI_MODEL ?? "openai/gpt-4.1-mini";
console.log(`Using model: ${modelId}\n`);
const baseModel = createOpenRouter({ apiKey })(modelId);

// Wrap with DevTools middleware exactly like the bot does
const model = wrapLanguageModel({
  model: baseModel,
  middleware: devToolsMiddleware(),
});

const weatherSchema = z.object({
  city: z.string().describe("City name"),
});

const weatherTool = tool({
  description: "Get the weather for a city",
  inputSchema: asSchema(weatherSchema),
  execute: async ({ city }: z.infer<typeof weatherSchema>) =>
    `The weather in ${city} is sunny, 22°C.`,
});

console.log("=== ToolLoopAgent with DevTools middleware ===");
const agent = new ToolLoopAgent({
  model,
  tools: { weather: weatherTool },
  stopWhen: stepCountIs(10),
});
const result = await agent.generate({
  prompt: "What is the weather in Buenos Aires? Use the weather tool.",
});
console.log("text:", result.text.slice(0, 100));
console.log("steps:", result.steps.length);
console.log("usage (last step):", JSON.stringify(result.usage));
console.log("totalUsage:", JSON.stringify(result.totalUsage));
for (const [i, step] of result.steps.entries()) {
  console.log(`  step[${i}] usage:`, JSON.stringify(step.usage));
}
