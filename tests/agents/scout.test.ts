import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scoutRepository } from "../../src/agents/scout";

describe("Scout Agent", () => {
  it("should identify important repository files", () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "atlas-scout-")
    );

    try {
      fs.writeFileSync(
        path.join(tempDir, "package.json"),
        "{}"
      );

      fs.writeFileSync(
        path.join(tempDir, "README.md"),
        "# Test"
      );

      const report = scoutRepository(tempDir);

      expect(report.filesFound).toContain("package.json");
      expect(report.filesFound).toContain("README.md");
      expect(report.missingFiles).toContain(".gitignore");
      expect(report.totalFiles).toBe(2);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
