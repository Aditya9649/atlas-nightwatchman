
import fs from "node:fs";
import path from "node:path";

export interface Checkpoint {
  runId: string;
  lastCompletedStep: string;
  completedSteps: string[];
  data: Record<string, unknown>;
  updatedAt: string;
}

const CHECKPOINT_DIRECTORY = path.resolve("checkpoints");

export function saveCheckpoint(checkpoint: Checkpoint): void {
  fs.mkdirSync(CHECKPOINT_DIRECTORY, { recursive: true });

  const filePath = path.join(
    CHECKPOINT_DIRECTORY,
    `${checkpoint.runId}.json`
  );

  const temporaryPath = `${filePath}.tmp`;

  fs.writeFileSync(
    temporaryPath,
    JSON.stringify(checkpoint, null, 2),
    "utf8"
  );

  fs.renameSync(temporaryPath, filePath);
}


export function loadCheckpoint(runId: string): Checkpoint | null {
  if (!/^run-\d+$/.test(runId)) {
    throw new Error("Invalid checkpoint run ID.");
  }

  const filePath = path.join(
    CHECKPOINT_DIRECTORY,
    `${runId}.json`
  );

  if (!fs.existsSync(filePath)) {
    return null;
  }

  const contents = fs.readFileSync(filePath, "utf8");

  // Remove a UTF-8 BOM if PowerShell added one.
  const cleanContents = contents.replace(/^\uFEFF/, "");

  return JSON.parse(cleanContents) as Checkpoint;
}
