---
title: Lifecycle Orchestration Release Gate
summary: Enforce the v5 seven-phase workflow contract, disjoint owned_paths, serialized shared manifests, hard pre-execute approval, bounded retries with circuit breaker, in-session checkpoints, and honest rollback.
kind: process
impact: high
tags: [lifecycle, orchestration, state-machine, release-gate]
applies_to: [lifecycle-orchestrator]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: NIST SP 800-160 Systems Security Engineering
    url: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final
---

# Lifecycle Orchestration Release Gate

## Preconditions

- Confirm resolved workflow routes, `resolver_mode`, workstream boundaries, strictly disjoint `owned_paths`, and shared-manifest serialization rules (`package.json`, lockfiles, `tsconfig.json`, generated indexes, database schemas, migrations, and shared barrel exports).
- Initialize an in-session compaction-resilient checkpoint handoff ledger (`objective`, `accepted_decisions`, `owned_paths`, `executed_checks`, `residual_risks`, `next_action`) without inventing unauthorized persistent state stores or undeclared files.
- Enforce the hard approval gate before `execute` (and before any destructive or high-authority phase) and confirm bounded retry limits (`max_iterations: 3`) plus circuit-breaker stop conditions.

## Procedure

1. Follow the canonical seven-phase contract (`route`, `plan`, `design`, `execute`, `integrate`, `verify`, `complete`), keeping inapplicable conditional phases visibly marked `skipped/condition_not_met`.
2. Freeze cross-workstream interfaces and assign non-overlapping `owned_paths` (or isolated worktrees) before parallel writes; serialize all shared-manifest and integration-surface mutations.
3. Pass each delegated workstream its handoff packet (`original_request`, `decisions_made`, `owned_paths`, `frozen_interfaces`, `verification_commands`) and enforce JIT reading of active skills before execution.
4. During `execute`, run fast inner-loop checks targeting changed files and cap repair loops at `max_iterations: 3`, requiring a fresh falsifiable hypothesis or diagnostic delta on each retry. Trip the circuit breaker immediately on duplicate error fingerprints without progress or out-of-scope regressions.
5. Integrate workstreams in dependency order, reconcile serialized shared manifests, update the compaction-resilient checkpoint ledger, and run outer-loop verification gates across the combined repository tree before reporting completion.

## Rollback

Apply ownership-scoped honest rollback without destructive repository-wide Git recovery:

- **Transactional Executables:** Rely on automatic byte-exact rollback only for executables that capture owned pre-write snapshots (`problem-checker --fix` and `.agent/skills/knowledge-compiler/scripts/knowledge-store.ts`).
- **Owned Background Processes & Deployments:** Stop only processes matching the recorded PID, cwd, command, port, and start time; roll back deployments only through a verified provider adapter with a recorded deployment ID.
- **Manual Source Edits:** Preserve all unrelated user edits and leave failed diffs inspectable for targeted repair or explicit user decision. Never run `git reset --hard`, `git clean`, or broad restores to force autonomous continuation.

## Exit Gate

Pass when every required phase and integrated outer-loop check passes under the 5-state taxonomy (`passed`, `failed`, `skipped`, `error`, `timeout`), optional skips remain explicitly disclosed (`skipped/condition_not_met`, `skipped/not_configured`), no unresolved circuit breaker or unapproved authority boundary remains, and the completion report emits `resolver_mode`, `owned_paths`, commands, changed files, verification evidence, rollback actions, non-mutating Candidate Lessons, and residual risk.
