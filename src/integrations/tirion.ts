
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export interface TirionResult {
  success: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  sessionId: string | null;
  timedOut: boolean;
}

const TIRION_PATH =
  "C:\\Users\\HP\\AppData\\Local\\Programs\\tirion\\tirion.exe";

export async function runTirion(
  prompt: string,
  workingDirectory: string = process.cwd(),
  timeoutSeconds = 900
): Promise<TirionResult> {
  if (!prompt.trim()) {
    throw new Error("Tirion prompt cannot be empty.");
  }

  if (
    !Number.isInteger(timeoutSeconds) ||
    timeoutSeconds < 1 ||
    timeoutSeconds > 1800
  ) {
    throw new Error("Invalid Tirion timeout.");
  }

  const absoluteDirectory = path.resolve(workingDirectory);

  if (
    !fs.existsSync(absoluteDirectory) ||
    !fs.statSync(absoluteDirectory).isDirectory()
  ) {
    throw new Error(
      `Invalid working directory: ${absoluteDirectory}`
    );
  }

  return new Promise((resolve, reject) => {
    const args = [
      "--mode", "build",
      "--prompt", prompt,
      "--format", "result-json",
      "--timeout", String(timeoutSeconds),
      "--access", "workspace",
      "--shell-sandbox", "required",
      "--prompt-permission-mode", "fail-on-ask",

      // Strict tool whitelist for the README test.
      "--allow-tool", "list_dir",
      "--allow-tool", "tree_view",
      "--allow-tool", "read_slice",
      "--allow-tool", "write_file",

      "--no-subagents"
    ];

    const child = spawn(TIRION_PATH, args, {
      cwd: absoluteDirectory,
      windowsHide: true,
      shell: false
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutSeconds * 1000 + 5000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on("close", (code) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      const sessionMatch = (
        stdout + "\n" + stderr
      ).match(/sess_[a-f0-9]+/i);

      resolve({
        success: code === 0 && !timedOut,
        exitCode: code,
        stdout,
        stderr,
        sessionId: sessionMatch?.[0] ?? null,
        timedOut
      });
    });
  });
}
