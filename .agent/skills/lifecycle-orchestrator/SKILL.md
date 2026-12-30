---
name: lifecycle-orchestrator
description: This skill should be used when the user asks to coordinate a multi-phase implementation, manage checkpoints and rollback, sequence multiple agents, or run an end-to-end delivery workflow.
metadata:
  id: lifecycle-orchestrator
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["coordinate a multi-phase implementation", "manage checkpoints and rollback", "sequence multiple agents", "run an end-to-end delivery workflow"]
  negative_triggers: ["make a single-file edit", "answer a code question", "write a task plan without execution"]
  coordinates_with: [project-planner, execution-reporter, problem-checker]
  capabilities: ["phase orchestration", "checkpoint planning", "rollback coordination", "handoff control"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Lifecycle Orchestrator

Coordinate multi-workstream delivery through the v5 seven-phase contract (`route`, `plan`, `design`, `execute`, `integrate`, `verify`, `complete`) with explicit ownership, hard pre-`execute` approval gates, bounded retries, and honest rollback.

## Workflow

1. Confirm resolved scope, `resolver_mode`, workstream dependencies, blast radius, and authorized side effects before mutating files.
2. Freeze cross-workstream interfaces and assign strictly disjoint `owned_paths` (or isolated worktrees) to every parallel mutating workstream; serialize edits to shared manifests (`package.json`, lockfiles, `tsconfig.json`, generated indexes, schemas, migrations, and shared barrel exports).
3. Enforce the hard approval gate before `execute` for autonomous multi-workstream writes and before any high-authority boundary (DDL, deploys, releases, skill generation).
4. Execute phases in dependency order with Just-In-Time (JIT) skill loading, fast inner-loop checks during iteration, and bounded retries (`max_iterations: 3`) requiring a fresh falsifiable hypothesis or diagnostic delta per retry.
5. Maintain an in-session compaction-resilient checkpoint ledger (`objective`, `accepted_decisions`, `owned_paths`, `executed_checks`, `residual_risks`, `next_action`) across phases and long-horizon runs (`timeout_minutes >= 60`) without inventing unauthorized persistent state stores.
6. Integrate workstreams in dependency order, run outer-loop integration verification on the combined working tree, and emit full execution evidence plus non-mutating Candidate Lessons.

## Invariants

- Trip the circuit breaker immediately and stop for user input if the identical error fingerprint recurs twice without root-cause progress or a fix causes out-of-scope regressions.
- Apply automatic byte-exact rollback only to transactional executables with owned pre-write snapshots (`problem-checker --fix`, `knowledge-store.ts`); preserve unrelated user edits and leave manual source diffs inspectable.
- Never hide `failed`, `skipped`, `error`, or `timeout` checks or broaden external authority through orchestration.

## LLM Red Flags

- Entering `execute` across multi-workstream writers without explicit pre-`execute` user approval or frozen cross-workstream interfaces.
- Running parallel writers over overlapping `owned_paths` or mutating shared manifests (`package.json`, lockfiles, `tsconfig.json`, migrations, barrel exports) concurrently.
- Inventing unauthorized persistent state/checkpoint files or `.agent/metrics/` stores instead of using the in-session checkpoint ledger.
- Executing automatic `git reset --hard`, `git clean`, or broad restores on manual source diffs to force autonomous continuation.
- Retrying an identical failure fingerprint blindly past `max_iterations: 3` without a fresh diagnostic hypothesis or stopping at the circuit breaker.
- Mutating `.agent/knowledge/` silently during non-`/knowledge` runs instead of emitting non-mutating Candidate Lessons.

## Resources

- [rules/engineering-spec.md](rules/engineering-spec.md) — v5 seven-phase gate, shared-manifest serialization, honest rollback boundaries, and exit criteria.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
