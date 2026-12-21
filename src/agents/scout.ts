import fs from "node:fs";
import path from "node:path";

export interface ScoutReport {
  repositoryPath: string;
  scannedAt: string;
  filesFound: string[];
  missingFiles: string[];
  totalFiles: number;
}

const IMPORTANT_FILES = [
  "package.json",
  "README.md",
  ".gitignore"
];

export function scoutRepository(repositoryPath: string): ScoutReport {
  const absolutePath = path.resolve(repositoryPath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Repository not found: ${absolutePath}`);
  }

  const files = fs.readdirSync(absolutePath, {
    withFileTypes: true
  });

  const filesFound = files
    .filter(file => file.isFile())
    .map(file => file.name);

  const missingFiles = IMPORTANT_FILES.filter(
    file => !filesFound.includes(file)
  );

  return {
    repositoryPath: absolutePath,
    scannedAt: new Date().toISOString(),
    filesFound,
    missingFiles,
    totalFiles: filesFound.length
  };
}
