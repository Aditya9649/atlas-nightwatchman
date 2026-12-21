
import { scoutRepository } from "./agents/scout";
import type { ScoutReport } from "./agents/scout";

import { createPlan } from "./agents/planner";
import type { PlannerTask } from "./agents/planner";

import { runOmegaReview } from "./omega/omega-reviewer";
import { logEvent } from "./storage/run-logger";

import {
  saveCheckpoint,
  loadCheckpoint
} from "./storage/checkpoint";

import type { Checkpoint } from "./storage/checkpoint";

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
      console.error(
        "Usage: npm run scout -- <repository-path>"
      );
      console.error(
        "Resume: npm run scout -- --resume <run-id>"
      );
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

  try {
    if (!isResume) {
      updateCheckpoint("RUN_STARTED", { target });
    }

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

      // Controlled crash simulation for recovery testing.
      if (process.env.NIGHTWATCH_CRASH_AFTER_PLAN === "1") {
        console.error(
          "SIMULATED CRASH AFTER PLAN_CREATED"
        );

        process.exit(99);
      }
    }

    console.log("\n===== SCOUT REPORT =====");
    console.log(JSON.stringify(report, null, 2));

    console.log("\n===== PLANNER TASKS =====");
    console.log(JSON.stringify(tasks, null, 2));

    let review: string;

    if (hasCompleted("REVIEW_COMPLETED")) {
      console.log(
        "Skipping Omega Reviewer: using saved review."
      );

      review = String(checkpoint.data.review);
    } else {
      console.log("\n===== OMEGA AI REVIEW =====");

      const reviewResult = await runOmegaReview(
        report,
        tasks
      );

      review = typeof reviewResult === "string"
        ? reviewResult
        : JSON.stringify(reviewResult, null, 2);

      logEvent(runId, "REVIEW_COMPLETED", { review });

      updateCheckpoint("REVIEW_COMPLETED", { review });
    }

    console.log("\n===== REVIEW RESULT =====");
    console.log(review);

    logEvent(runId, "RUN_COMPLETED");

    updateCheckpoint("RUN_COMPLETED");

    console.log("\nRun completed successfully.");
    console.log("Checkpoint saved.");
    console.log("Run ID:", runId);

  } catch (error) {
    logEvent(runId, "RUN_FAILED", {
      error: error instanceof Error
        ? error.message
        : String(error)
    });

    console.error("NightWatch failed:", error);
    process.exit(1);
  }
}

main();
