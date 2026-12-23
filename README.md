# ATLAS NightWatch

**An AI-powered repository maintenance system built with Omega and Tirion.**

ATLAS NightWatch is an experimental autonomous repository maintenance system that uses specialized AI agents to inspect code repositories, identify maintenance tasks, plan work, and execute approved changes with verification and persistent run records.

## Overview

NightWatch combines agent orchestration, controlled code execution, and repository monitoring to make software maintenance more transparent and recoverable.

Its design emphasizes three principles:

- **Autonomy with oversight:** AI agents can propose work, but changes require human approval and policy validation.
- **Verifiable execution:** A task is not considered successful just because an AI model reports success. The system checks the resulting file.
- **Recoverability:** Workflow progress is saved through checkpoints so interrupted runs can resume from completed steps.

## Architecture and Components

| Component | Responsibility |
|---|---|
| Scout | Inspects repository files and identifies missing or relevant files. |
| Planner | Converts Scout findings into proposed maintenance tasks. |
| Reviewer | Reviews the proposed plan. |
| Developer | Validates tasks, requests approval, and coordinates approved changes through Tirion. |
| Tirion Integration | Executes controlled file operations using a local AI model. |
| Checkpoint Storage | Persists workflow progress and completed tasks. |
| Run Logger | Records timestamped workflow events in JSONL format. |
| Watch Mode | Performs recurring read-only repository scans and detects file additions, deletions, and modifications using SHA-256 fingerprints. |

## Technology Stack

- TypeScript
- Node.js
- [Omega Agent Framework](https://github.com/FutureAGI)
- Tirion
- Ollama
- Qwen 2.5 3B
- Vitest
- Git

## Safety and Human Oversight

NightWatch is designed with controlled execution rather than unrestricted repository access.

- Maintenance tasks are validated against an explicit policy.
- Human approval is required before the Developer executes an eligible task.
- Tirion runs with a restricted tool configuration and shell sandbox.
- File creation is verified after execution.
- Changes are not automatically merged.
- Watch Mode is read-only and does not modify monitored files.

The current Developer implementation is deliberately narrow: it supports an approved README creation workflow rather than unrestricted code modification.

## Reliability and Recovery

NightWatch includes persistent checkpoints and timestamped JSONL run logs.

The workflow has been tested with an intentional process interruption after planning. On resume, previously completed Scout and Planner steps were skipped instead of being repeated.

The project also includes automated tests for agents, checkpoint storage, and security validation.

## Long-Running Monitoring Evidence

A read-only Watch Mode run was completed against an isolated test repository.

| Metric | Result |
|---|---:|
| Runtime | Approximately 9 hours |
| Completed scan cycles | 109 |
| Failed scans | 0 |
| Malformed JSONL log entries | 0 |
| Shutdown | Clean |

Run ID: `watch-1797972134143`

Watch Mode detects repository file changes between scans. It is a monitoring process, not an autonomous code-modification process.

## Getting Started

### Requirements

- Node.js
- npm
- Ollama with a compatible local model
- Git

### Install dependencies

```bash
npm install
```

### Run tests

```bash
npm test
```

### Type-check the project

```bash
npx tsc --noEmit
```

### Run the agent workflow

```bash
npm run scout
```

### Run read-only monitoring

```bash
npm run watch -- "./path-to-repository" 300
```

The final argument specifies the scan interval in seconds. The default interval is 300 seconds.

## Project Status

ATLAS NightWatch is an active hackathon prototype.

Implemented and tested:
- Omega-based Scout, Planner, and Reviewer workflow.
- Tirion integration through TypeScript.
- Human approval and task policy validation.
- Verified README file creation.
- Persistent workflow checkpoints.
- Process interruption and resume testing.
- Timestamped JSONL run logging.
- SHA-256-based read-only repository monitoring.
- Automated tests.

The project is still evolving. Broader autonomous code repair, expanded task policies, and further integration with code-quality analysis are future development areas.

## Safety Philosophy

**AI should be able to inspect, reason, and propose. Execution should remain controlled, observable, and verifiable.**