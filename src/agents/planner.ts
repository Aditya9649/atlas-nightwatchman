import type { ScoutReport } from "./scout";

export interface PlannerTask {
  id: string;
  title: string;
  reason: string;
  priority: "high" | "medium";
  status: "pending";
}

export function createPlan(report: ScoutReport): PlannerTask[] {
  const tasks: PlannerTask[] = [];

  for (const file of report.missingFiles) {
    tasks.push({
      id: `TASK-${file.replace(/[^a-zA-Z0-9]/g, "-")}`,
      title: `Create missing ${file}`,
      reason: `${file} was not found in the repository.`,
      priority: file === "README.md" ? "high" : "medium",
      status: "pending"
    });
  }

  return tasks;
}