
import { describe, it, expect } from "vitest";

import { validateTask } from "../../src/security/task-validator";

import {
  createApprovalRecord,
  isApproved
} from "../../src/security/approval";

import { runDeveloper } from "../../src/agents/developer";

import type { PlannerTask } from "../../src/agents/planner";

const safeTask: PlannerTask = {
  id: "TASK-README",
  title: "Create missing README.md",
  reason: "README.md was not found in the repository.",
  priority: "high",
  status: "pending"
};

describe("NightWatch Security", () => {
  it("allows an explicitly permitted README task", () => {
    expect(validateTask(safeTask).allowed).toBe(true);
  });

  it("rejects an unapproved file type", () => {
    const task: PlannerTask = {
      ...safeTask,
      title: "Create missing package.json"
    };

    expect(validateTask(task).allowed).toBe(false);
  });

  it("rejects a task that is not pending", () => {
    const task: PlannerTask = {
      ...safeTask,
      status: "completed" as "pending"
    };

    expect(validateTask(task).allowed).toBe(false);
  });

  it("creates an explicit approval record", () => {
    const record = createApprovalRecord(
      safeTask,
      true,
      "human-operator"
    );

    expect(isApproved(record)).toBe(true);
  });

  it("rejects approval without an approver identity", () => {
    expect(() =>
      createApprovalRecord(safeTask, true)
    ).toThrow();
  });

  it("keeps unapproved tasks unapproved", () => {
    const record = createApprovalRecord(
      safeTask,
      false
    );

    expect(isApproved(record)).toBe(false);
  });

  it("prevents Developer from executing an unapproved task", async () => {
    const approval = createApprovalRecord(
      safeTask,
      false
    );

    await expect(
      runDeveloper(
        safeTask,
        process.cwd(),
        approval
      )
    ).rejects.toThrow(
      "Human approval is required before execution."
    );
  });

  it("prevents Developer from using approval for another task", async () => {
    const anotherTask: PlannerTask = {
      ...safeTask,
      id: "TASK-OTHER"
    };

    const approval = createApprovalRecord(
      anotherTask,
      true,
      "human-operator"
    );

    await expect(
      runDeveloper(
        safeTask,
        process.cwd(),
        approval
      )
    ).rejects.toThrow(
      "Approval record does not match the requested task."
    );
  });

  it("prevents Developer from executing a task rejected by policy", async () => {
    const unsafeTask: PlannerTask = {
      ...safeTask,
      title: "Create missing package.json"
    };

    const approval = createApprovalRecord(
      unsafeTask,
      true,
      "human-operator"
    );

    await expect(
      runDeveloper(
        unsafeTask,
        process.cwd(),
        approval
      )
    ).rejects.toThrow(
      "Task rejected by security policy:"
    );
  });
});
