
import fs from "node:fs";
import path from "node:path";

export interface RunEvent {
  runId: string;
  timestamp: string;
  event: string;
  details: Record<string, unknown>;
}

const RUNS_DIRECTORY = path.resolve("runs");

export function logEvent(
  runId: string,
  event: string,
  details: Record<string, unknown> = {}
): RunEvent {
  fs.mkdirSync(RUNS_DIRECTORY, { recursive: true });

  const entry: RunEvent = {
    runId,
    timestamp: new Date().toISOString(),
    event,
    details
  };

  const logPath = path.join(RUNS_DIRECTORY, `${runId}.jsonl`);

  fs.appendFileSync(
    logPath,
    JSON.stringify(entry) + "\n",
    "utf8"
  );

  return entry;
}
