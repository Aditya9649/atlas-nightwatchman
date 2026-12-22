
import type { PlannerTask } from "../agents/planner";

export interface TaskValidation {
  allowed: boolean;
  reason: string;
}

// Initial MVP allowlist.
// Only README.md creation is permitted automatically
// by the validation policy. Human approval is still required.
const ALLOWED_FILES = new Set([
  "README.md"
]);

export function validateTask(
  task: PlannerTask
): TaskValidation {
  if (!task.id || !task.title || !task.reason) {
    return {
      allowed: false,
      reason: "Task is missing required information."
    };
  }

  if (task.status !== "pending") {
    return {
      allowed: false,
      reason: "Task is not pending."
    };
  }

  const match = task.title.match(
    /^Create missing ([A-Za-z0-9._-]+)$/
  );

  if (!match) {
    return {
      allowed: false,
      reason: "Task does not match the permitted task format."
    };
  }

  const filename = match[1];

  if (!ALLOWED_FILES.has(filename)) {
    return {
      allowed: false,
      reason: `Creation of ${filename} is not permitted by the current policy.`
    };
  }

  return {
    allowed: true,
    reason: "Task passed the initial safety policy."
  };
}
