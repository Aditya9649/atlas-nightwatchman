
import {
  chatCompletionsModel,
  runAgent
} from "@future-agi/omega-core";

async function main() {
  const model = chatCompletionsModel({
    id: "local-qwen",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "qwen2.5:3b",
    apiKey: "ollama"
  });

  const result = await runAgent(
    {
      name: "NightWatch Omega Agent",
      instructions:
        "You are an AI agent working for ATLAS NightWatch. Give concise and accurate answers.",
      model: model.id
    },
    "Introduce yourself and explain your role in ATLAS NightWatch.",
    {
      providers: [model]
    }
  );

  console.log("\n===== OMEGA AGENT RESPONSE =====");
  console.log(result.content);
}

main().catch(error => {
  console.error("Omega agent failed:", error);
  process.exit(1);
});
