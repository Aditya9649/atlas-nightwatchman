
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

import { scoutRepository } from "./agents/scout";
import { logEvent } from "./storage/run-logger";

const args = process.argv.slice(2);
const target = args[0];
const intervalSeconds = Number(args[1] || 300);

if (!target) {
  console.error(
    "Usage: npm run watch -- <repository-path> [interval-seconds]"
  );
  process.exit(1);
}

if (!Number.isFinite(intervalSeconds) || intervalSeconds < 5) {
  console.error("Interval must be at least 5 seconds.");
  process.exit(1);
}

const runId = `watch-${Date.now()}`;

let previousSnapshot: Record<string, string> | null = null;
let cycle = 0;
let stopped = false;

function createSnapshot(
  repositoryPath: string
): Record<string, string> {
  const snapshot: Record<string, string> = {};

  function walk(directory: string, relative = ""): void {
    const entries = fs.readdirSync(directory, {
      withFileTypes: true
    });

    for (const entry of entries) {
      const relativePath = path.join(relative, entry.name);
      const absolutePath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        walk(absolutePath, relativePath);
      } else if (entry.isFile()) {
        const content = fs.readFileSync(absolutePath);

        snapshot[relativePath] = createHash("sha256")
          .update(content)
          .digest("hex");
      }
    }
  }

  walk(repositoryPath);
  return snapshot;
}

function stop(): void {
  if (stopped) return;

  stopped = true;

  logEvent(runId, "WATCH_STOPPED", {
    cycles: cycle
  });

  console.log(`\nWatch stopped. Run ID: ${runId}`);
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

async function monitor(): Promise<void> {
  const absoluteTarget = path.resolve(target!);

  logEvent(runId, "WATCH_STARTED", {
    target: absoluteTarget,
    intervalSeconds,
    fingerprint: "SHA-256"
  });

  console.log("NightWatch read-only monitoring started.");
  console.log("Run ID:", runId);
  console.log("Press Ctrl+C to stop.");

  while (!stopped) {
    cycle++;

    try {
      const report = scoutRepository(absoluteTarget);
      const currentSnapshot = createSnapshot(absoluteTarget);

      let added: string[] = [];
      let deleted: string[] = [];
      let modified: string[] = [];

      const previous = previousSnapshot;

      if (previous !== null) {
        const previousFiles = Object.keys(previous);
        const currentFiles = Object.keys(currentSnapshot);

        added = currentFiles.filter(
          file => !(file in previous)
        );

        deleted = previousFiles.filter(
          file => !(file in currentSnapshot)
        );

        modified = currentFiles.filter(
          file =>
            file in previous &&
            currentSnapshot[file] !== previous[file]
        );
      }

      const changed =
        added.length > 0 ||
        deleted.length > 0 ||
        modified.length > 0;

      logEvent(runId, "WATCH_SCAN_COMPLETED", {
        cycle,
        totalFiles: report.totalFiles,
        missingFiles: report.missingFiles,
        changed,
        added,
        deleted,
        modified
      });

      console.log(
        `[${report.scannedAt}] Cycle ${cycle}: ` +
        `${Object.keys(currentSnapshot).length} files; changed: ${changed}`
      );

      if (changed) {
        console.log("Added:", added);
        console.log("Deleted:", deleted);
        console.log("Modified:", modified);
      }

      previousSnapshot = currentSnapshot;

    } catch (error) {
      logEvent(runId, "WATCH_SCAN_FAILED", {
        cycle,
        error: error instanceof Error
          ? error.message
          : String(error)
      });

      console.error(`Cycle ${cycle} failed:`, error);
    }

    if (!stopped) {
      await new Promise<void>(resolve => {
        setTimeout(resolve, intervalSeconds * 1000);
      });
    }
  }
}

monitor().catch(error => {
  logEvent(runId, "WATCH_FAILED", {
    error: error instanceof Error ? error.message : String(error)
  });

  console.error("Watch failed:", error);
  process.exitCode = 1;
});
