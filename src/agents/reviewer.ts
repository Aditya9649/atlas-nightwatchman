
export interface ReviewResult {
  summary: string;
  risks: string[];
  recommendation: string;
}

export async function reviewRepository(
  report: unknown
): Promise<ReviewResult> {
  const prompt = `
You are the AI reviewer for ATLAS NightWatch.

Analyse only the information provided below.

${JSON.stringify(report, null, 2)}

Rules:
- Do not invent missing files or security problems.
- Do not claim that security checks were performed.
- Do not claim that files are outdated unless evidence is provided.
- If no issues are detected, clearly say so.
- Return valid JSON only.

Required format:
{
  "summary": "Short summary",
  "risks": ["Risk 1", "Risk 2"],
  "recommendation": "Recommended next action"
}

The risks field must always be an array of strings.
`;

  const response = await fetch(
    "http://127.0.0.1:11434/api/generate",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "qwen2.5:3b",
        prompt,
        stream: false,
        format: "json"
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Ollama error: ${response.status}`);
  }

  const data = await response.json();
  const result = JSON.parse(data.response);

  if (
    typeof result.summary !== "string" ||
    !Array.isArray(result.risks) ||
    !result.risks.every((risk: unknown) => typeof risk === "string") ||
    typeof result.recommendation !== "string"
  ) {
    throw new Error("AI reviewer returned an invalid response.");
  }

  return result as ReviewResult;
}
