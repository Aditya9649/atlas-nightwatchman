
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { scoutRepository } from "./agents/scout";
import type { ScoutReport } from "./agents/scout";

import { createPlan } from "./agents/planner";
import type { PlannerTask } from "./agents/planner";

import { runDeveloper } from "./agents/developer";
import { validateTask } from "./security/task-validator";
import { createApprovalRecord } from "./security/approval";

import { runOmegaReview } from "./omega/omega-reviewer";
import { logEvent } from "./storage/run-logger";

import {
  saveCheckpoint,
  loadCheckpoint
} from "./storage/checkpoint";

import type { Checkpoint } from "./storage/checkpoint";

interface SavedDeveloperResult {
  taskId: string;
  status: string;
  [key: string]: unknown;
}

async function main() {
  const args = process.argv.slice(2);

  const resumeIndex = args.indexOf("--resume");
  const isResume = resumeIndex !== -1;

  let runId: string;
  let target: string;
  let checkpoint: Checkpoint;

  if (isResume) {
    runId = args[resumeIndex + 1] || "";

    if (!/^run-\d+$/.test(runId)) {
      console.error("Invalid run ID.");
      process.exit(1);
    }

    const savedCheckpoint = loadCheckpoint(runId);

    if (!savedCheckpoint) {
      console.error("Checkpoint not found:", runId);
      process.exit(1);
    }

    checkpoint = savedCheckpoint;

    if (checkpoint.completedSteps.includes("RUN_COMPLETED")) {
      console.log("This run is already completed.");
      console.log("Run ID:", runId);
      return;
    }

    target = String(checkpoint.data.target || "");

    if (!target) {
      console.error("Checkpoint does not contain a repository path.");
      process.exit(1);
    }

    console.log("Resuming run:", runId);

    logEvent(runId, "RUN_RESUMED", {
      lastCompletedStep: checkpoint.lastCompletedStep
    });

  } else {
    target = args[0] || "";

    if (!target) {
      console.error("Usage: npm run scout -- <repository-path>");
      console.error("Resume: npm run scout -- --resume <run-id>");
      process.exit(1);
    }

    runId = `run-${Date.now()}`;

    checkpoint = {
      runId,
      lastCompletedStep: "STARTED",
      completedSteps: [],
      data: {},
      updatedAt: new Date().toISOString()
    };

    logEvent(runId, "RUN_STARTED", { target });
  }

  function hasCompleted(step: string): boolean {
    return checkpoint.completedSteps.includes(step);
  }

  function updateCheckpoint(
    step: string,
    data: Record<string, unknown> = {}
  ) {
    checkpoint.lastCompletedStep = step;

    if (!checkpoint.completedSteps.includes(step)) {
      checkpoint.completedSteps.push(step);
    }

    checkpoint.data = {
      ...checkpoint.data,
      ...data
    };

    checkpoint.updatedAt = new Date().toISOString();

    saveCheckpoint(checkpoint);
  }

  function getSavedDeveloperResults(): SavedDeveloperResult[] {
    const saved = checkpoint.data.developerResults;

    if (!Array.isArray(saved)) {
      return [];
    }

    return saved.filter(
      (item): item is SavedDeveloperResult =>
        typeof item === "object" &&
        item !== null &&
        typeof item.taskId === "string" &&
        typeof item.status === "string"
    );
  }

  // Save a task result and any related checkpoint changes
  // together in one checkpoint write.
  function saveDeveloperResult(
    result: SavedDeveloperResult,
    additionalData: Record<string, unknown> = {}
  ) {
    const previous = getSavedDeveloperResults();

    const updated = [
      ...previous.filter(
        item => item.taskId !== result.taskId
      ),
      result
    ];

    updateCheckpoint("DEVELOPER_PROGRESS", {
      developerResults: updated,
      ...additionalData
    });
  }

  try {
    if (!isResume) {
      updateCheckpoint("RUN_STARTED", { target });
    }

    // STEP 1: SCOUT
    let report: ScoutReport;

    if (hasCompleted("SCOUT_COMPLETED")) {
      console.log("Skipping Scout: using saved report.");
      report = checkpoint.data.scoutReport as ScoutReport;
    } else {
      console.log("Running Scout...");

      report = scoutRepository(target);

      logEvent(runId, "SCOUT_COMPLETED", {
        totalFiles: report.totalFiles,
        missingFiles: report.missingFiles
      });

      updateCheckpoint("SCOUT_COMPLETED", {
        scoutReport: report
      });
    }

    // STEP 2: PLANNER
    let tasks: PlannerTask[];

    if (hasCompleted("PLAN_CREATED")) {
      console.log("Skipping Planner: using saved tasks.");
      tasks = checkpoint.data.plannerTasks as PlannerTask[];
    } else {
      console.log("Running Planner...");

      tasks = createPlan(report);

      logEvent(runId, "PLAN_CREATED", {
        taskCount: tasks.length
      });

      updateCheckpoint("PLAN_CREATED", {
        plannerTasks: tasks
      });

      if (process.env.NIGHTWATCH_CRASH_AFTER_PLAN === "1") {
        console.error("SIMULATED CRASH AFTER PLAN_CREATED");
        process.exit(99);
      }
    }

    console.log("\n===== SCOUT REPORT =====");
    console.log(JSON.stringify(report, null, 2));

    console.log("\n===== PLANNER TASKS =====");
    console.log(JSON.stringify(tasks, null, 2));

    // STEP 3: OMEGA REVIEWER
    let review: string;

    if (hasCompleted("REVIEW_COMPLETED")) {
      console.log("Skipping Omega Reviewer: using saved review.");
      review = String(checkpoint.data.review);
    } else {
      console.log("\n===== OMEGA AI REVIEW =====");

      const reviewResult = await runOmegaReview(report, tasks);

      review = typeof reviewResult === "string"
        ? reviewResult
        : JSON.stringify(reviewResult, null, 2);

      logEvent(runId, "REVIEW_COMPLETED", { review });

      updateCheckpoint("REVIEW_COMPLETED", { review });
    }

    console.log("\n===== REVIEW RESULT =====");
    console.log(review);

    // STEP 4: DEVELOPER
    if (hasCompleted("DEVELOPER_COMPLETED")) {
      console.log("\nSkipping Developer: using saved results.");

      console.log(
        JSON.stringify(
          checkpoint.data.developerResults,
          null,
          2
        )
      );

    } else {
      const interruptedTask =
        checkpoint.data.developerTaskInProgress;

      if (
        typeof interruptedTask === "string" &&
        interruptedTask.length > 0
      ) {
        throw new Error(
          `Developer task ${interruptedTask} was interrupted. ` +
          "Inspect the repository manually before resuming."
        );
      }

      console.log("\n===== DEVELOPER AGENT =====");

      const terminal = createInterface({
        input: stdin,
        output: stdout
      });

      try {
        for (const task of tasks) {
          const previousResult = getSavedDeveloperResults().find(
            item => item.taskId === task.id
          );

          if (
            previousResult &&
            [
              "completed",
              "rejected_by_policy",
              "not_approved"
            ].includes(previousResult.status)
          ) {
            console.log(
              `Skipping ${task.id}: previously recorded as ${previousResult.status}.`
            );
            continue;
          }

          console.log("\n--------------------------------");
          console.log("Task:", task.id);
          console.log("Title:", task.title);
          console.log("Reason:", task.reason);
          console.log("Priority:", task.priority);

          const validation = validateTask(task);

          if (!validation.allowed) {
            console.log("POLICY REJECTED:", validation.reason);

            logEvent(runId, "TASK_REJECTED_POLICY", {
              taskId: task.id,
              reason: validation.reason
            });

            saveDeveloperResult({
              taskId: task.id,
              status: "rejected_by_policy",
              reason: validation.reason
            });

            continue;
          }

          const answer = await terminal.question(
            "\nApprove this task for Tirion? (y/n): "
          );

          const approved =
            answer.trim().toLowerCase() === "y";

          const approval = createApprovalRecord(
            task,
            approved,
            approved ? "human-operator" : null
          );

          if (!approved) {
            console.log(
              "Task not approved. Tirion will not execute it."
            );

            logEvent(runId, "TASK_NOT_APPROVED", {
              taskId: task.id
            });

            saveDeveloperResult({
              taskId: task.id,
              status: "not_approved"
            });

            continue;
          }

          logEvent(runId, "DEVELOPER_TASK_STARTED", {
            taskId: task.id
          });

          updateCheckpoint("DEVELOPER_TASK_STARTED", {
            developerTaskInProgress: task.id
          });

          console.log("\nApproval recorded. Starting Tirion...");

          const result = await runDeveloper(
            task,
            target,
            approval
          );

          if (!result.success) {
            logEvent(runId, "DEVELOPER_TASK_FAILED", {
              taskId: task.id,
              verification: result.verification,
              exitCode: result.tirionResult.exitCode
            });

            throw new Error(
              `Developer could not verify successful completion of ${task.id}.`
            );
          }

          logEvent(runId, "DEVELOPER_TASK_COMPLETED", {
            taskId: task.id,
            verification: result.verification
          });

          // Atomically save the completed result and clear
          // the in-progress marker in the same checkpoint.
          saveDeveloperResult(
            {
              taskId: task.id,
              status: "completed",
              verification: result.verification
            },
            {
              developerTaskInProgress: null
            }
          );

          console.log("Developer task verified successfully.");
        }

      } finally {
        terminal.close();
      }

      logEvent(runId, "DEVELOPER_COMPLETED", {
        taskCount: tasks.length,
        resultCount: getSavedDeveloperResults().length
      });

      updateCheckpoint("DEVELOPER_COMPLETED", {
        developerTaskInProgress: null
      });
    }

    // STEP 5: COMPLETE RUN
    logEvent(runId, "RUN_COMPLETED", {
      completedSteps: checkpoint.completedSteps
    });

    updateCheckpoint("RUN_COMPLETED");

    console.log("\n===== NIGHTWATCH RESULT =====");
    console.log("Run completed.");
    console.log("Run ID:", runId);
    console.log("Checkpoint saved.");
    console.log("Run log saved.");

  } catch (error) {
    logEvent(runId, "RUN_FAILED", {
      error: error instanceof Error
        ? error.message
        : String(error)
    });

    console.error("\nNightWatch failed:", error);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error("Fatal NightWatch error:", error);
  process.exitCode = 1;
});
