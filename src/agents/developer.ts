
import type { PlannerTask } from "./planner";

import {
  validateTask
} from "../security/task-validator";

import {
  isApproved,
  type ApprovalRecord
} from "../security/approval";

import {
  runTirion,
  type TirionResult
} from "../integrations/tirion";

import path from "node:path";
import fs from "node:fs";

export interface DeveloperResult {
  taskId: string;
  success: boolean;
  repositoryPath: string;
  tirionResult: TirionResult;
  verification: {
    fileExists: boolean;
    fileIsNonEmpty: boolean;
  };
  completedAt: string;
}

export async function runDeveloper(
  task: PlannerTask,
  repositoryPath: string,
  approval: ApprovalRecord
): Promise<DeveloperResult> {

  // 1. Validate the task.
  const validation = validateTask(task);

  if (!validation.allowed) {
    throw new Error(
      `Task rejected by security policy: ${validation.reason}`
    );
  }

  // 2. Verify the approval record.
  if (approval.taskId !== task.id) {
    throw new Error(
      "Approval record does not match the requested task."
    );
  }

  if (!isApproved(approval)) {
    throw new Error(
      "Human approval is required before execution."
    );
  }

  // 3. Validate repository path.
  const absolutePath = path.resolve(repositoryPath);

  if (
    !fs.existsSync(absolutePath) ||
    !fs.statSync(absolutePath).isDirectory()
  ) {
    throw new Error("Invalid repository directory.");
  }

  // 4. Confirm README is still missing.
  const readmePath = path.join(
    absolutePath,
    "README.md"
  );

  if (fs.existsSync(readmePath)) {
    throw new Error(
      "README.md already exists. Refusing to overwrite it."
    );
  }

  // 5. Construct the restricted task prompt.
  const prompt = `
You are the Developer agent of ATLAS NightWatch.

APPROVED TASK ID: ${task.id}
TASK TITLE: ${task.title}
REASON: ${task.reason}
PRIORITY: ${task.priority}

Your assignment:
Create a new README.md file in the current workspace.

Safety rules:
1. Work only inside the current repository workspace.
2. Create README.md only.
3. Do not modify economic or production data.
4. Do not delete existing files.
5. Do not overwrite existing files.
6. Do not change Git branches or create commits.
7. Do not install packages.
8. If the task is ambiguous or unsafe, stop.
9. Report what you created.
10. Do not claim success unless the file was created.

Return a concise completion report.
`;

  // 6. Execute Tirion.
  const tirionResult = await runTirion(
    prompt,
    absolutePath,
    900
  );

  // 7. Verify the actual filesystem result.
  const fileExists = fs.existsSync(readmePath);

  const fileIsNonEmpty = fileExists
    ? fs.statSync(readmePath).size > 0
    : false;

  const verified =
    tirionResult.success &&
    fileExists &&
    fileIsNonEmpty;

  return {
    taskId: task.id,
    success: verified,
    repositoryPath: absolutePath,
    tirionResult,
    verification: {
      fileExists,
      fileIsNonEmpty
    },
    completedAt: new Date().toISOString()
  };
}
