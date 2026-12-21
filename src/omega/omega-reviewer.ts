
import {
  chatCompletionsModel,
  runAgent
} from "@future-agi/omega-core";

const model = chatCompletionsModel({
  id: "local-qwen",
  baseUrl: "http://127.0.0.1:11434/v1",
  model: "qwen2.5:3b",
  apiKey: "ollama"
});

export async function runOmegaReview(
  scoutReport: unknown,
  plannerTasks: unknown
) {
  const input = `
Review this repository scan and task plan.

SCOUT REPORT:
${JSON.stringify(scoutReport, null, 2)}

PLANNER TASKS:
${JSON.stringify(plannerTasks, null, 2)}

Rules:
- Only use the evidence provided.
- Do not invent security vulnerabilities.
- Identify actual missing files or tasks.
- If no issues are found, say so.
- Recommend the next safe action.
`;

  const result = await runAgent(
    {
      name: "ATLAS NightWatch Reviewer",
      instructions:
        "You are a careful repository maintenance reviewer. Be accurate, evidence-based and concise.",
      model: model.id
    },
    input,
    {
      providers: [model]
    }
  );

  return result.content;
}
