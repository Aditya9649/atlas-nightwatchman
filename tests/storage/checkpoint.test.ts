
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

import {
  saveCheckpoint,
  loadCheckpoint
} from "../../src/storage/checkpoint";

import type { Checkpoint } from "../../src/storage/checkpoint";

describe("NightWatch Checkpoint Recovery", () => {
  it("preserves completed Developer tasks after saving and loading", () => {
    const runId = `run-${Date.now()}`;

    const checkpoint: Checkpoint = {
      runId,
      lastCompletedStep: "DEVELOPER_PROGRESS",
      completedSteps: [
        "RUN_STARTED",
        "SCOUT_COMPLETED",
        "PLAN_CREATED",
        "REVIEW_COMPLETED",
        "DEVELOPER_TASK_STARTED",
        "DEVELOPER_PROGRESS"
      ],
      data: {
        target: process.cwd(),
        developerTaskInProgress: null,
        developerResults: [
          {
            taskId: "TASK-README",
            status: "completed",
            verification: {
              fileExists: true,
              fileIsNonEmpty: true
            }
          }
        ]
      },
      updatedAt: new Date().toISOString()
    };

    try {
      saveCheckpoint(checkpoint);

      const restored = loadCheckpoint(runId);

      expect(restored).not.toBeNull();

      expect(
        restored?.data.developerTaskInProgress
      ).toBeNull();

      expect(
        restored?.data.developerResults
      ).toEqual(checkpoint.data.developerResults);
    } finally {
      const checkpointPath = path.resolve(
        "checkpoints",
        `${runId}.json`
      );

      if (fs.existsSync(checkpointPath)) {
        fs.unlinkSync(checkpointPath);
      }
    }
  });

  it("preserves an interrupted Developer task marker", () => {
    const runId = `run-${Date.now() + 1}`;

    const checkpoint: Checkpoint = {
      runId,
      lastCompletedStep: "DEVELOPER_TASK_STARTED",
      completedSteps: [
        "RUN_STARTED",
        "SCOUT_COMPLETED",
        "PLAN_CREATED",
        "REVIEW_COMPLETED",
        "DEVELOPER_TASK_STARTED"
      ],
      data: {
        target: process.cwd(),
        developerTaskInProgress: "TASK-README",
        developerResults: []
      },
      updatedAt: new Date().toISOString()
    };

    try {
      saveCheckpoint(checkpoint);

      const restored = loadCheckpoint(runId);

      expect(
        restored?.data.developerTaskInProgress
      ).toBe("TASK-README");
    } finally {
      const checkpointPath = path.resolve(
        "checkpoints",
        `${runId}.json`
      );

      if (fs.existsSync(checkpointPath)) {
        fs.unlinkSync(checkpointPath);
      }
    }
  });
});
