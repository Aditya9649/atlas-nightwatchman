
import type { PlannerTask } from "../agents/planner";

export interface ApprovalRecord {
  taskId: string;
  approved: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
  reason: string;
}

export function createApprovalRecord(
  task: PlannerTask,
  approved: boolean,
  approvedBy: string | null = null
): ApprovalRecord {
  if (approved && !approvedBy?.trim()) {
    throw new Error(
      "An approver identity is required."
    );
  }

  return {
    taskId: task.id,
    approved,
    approvedBy: approved ? approvedBy : null,
    approvedAt: approved
      ? new Date().toISOString()
      : null,
    reason: approved
      ? "Explicit human approval recorded."
      : "Task has not been approved."
  };
}

export function isApproved(
  record: ApprovalRecord
): boolean {
  return (
    record.approved &&
    Boolean(record.approvedBy) &&
    Boolean(record.approvedAt)
  );
}
