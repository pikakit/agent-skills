---
trigger: model_decision
id: autopilot
schema_version: 2.0.0
version: 5.2.0
type: governance
risk_tier: high
activation: conditional
canonical_topics: [multi-workstream-authority, workstream-ownership, autopilot-boundaries]
applies_to: [autopilot-workflow]
coordinates_with:
  skills: [lifecycle-orchestrator, project-planner, code-constitution, context-engineering, execution-reporter, code-craft, security-scanner, test-architect, smart-router]
  workflows: [autopilot]
  knowledge: []
last_reviewed: 2026-12-30
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/workflow.schema.json
  - internal_ref: .agent/standards/checkpoint-ledger.schema.json
  - internal_ref: .agent/standards/candidate-lesson.schema.json
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Autopilot Governance

Apply only when the selected workflow is [`/autopilot`](../workflows/autopilot.md). The workflow descriptor owns its routes, phases, approval gates, and completion contract; this rule defines multi-workstream authority boundaries.

## Activation and Authority

Use `/autopilot` for user-approved multi-workstream implementation (`effort: deep`), never for analysis-only tasks or small isolated edits.

**Hard Approval Gate Before `execute`:** After `route`, `plan`, and any `design` work, stop for explicit user approval of workstream boundaries, isolation tier (`owned_paths` or `git worktree`), shared-manifest serialization, and verification scope before autonomous writes.

Approval authorizes only the agreed plan and repository scope — never deletion, deploy, release, account changes, external messaging, production writes, network side effects, Git history changes, or unrelated cleanup. Continue within scope until completion, user pause/change, unresolved route/tool, material behavior/interface/authority fork, out-of-scope/destructive requirement, or verifier `REJECTED`/circuit-breaker/error/timeout.

## Canonical Skill Set

Resolve with `--auto-context --effort deep` (plus `--scope`/`--changed-from` when narrowing monorepos, or `declarative_fallback` in consumer repos). Required skills: `project-planner`, `lifecycle-orchestrator`, `code-constitution`, `context-engineering`, `execution-reporter`, `code-craft`, `security-scanner` (`security-audit`, `load_mode: on_failure`), and `test-architect`.

Load conditional domain skills (including `smart-router` under ambiguity or `declarative_fallback`) per JIT `load_mode: full` and lazy `load_mode: on_failure` rules in [execution-protocol.md §2](../workflows/references/execution-protocol.md#2-effort-proportionality-and-just-in-time-jit-skill-loading). Missing required capabilities, descriptors, or entrypoints fail closed; never invent substitute roles or commands.

## Seven-Phase Contract

Execute `route`, `plan`, `design`, `execute`, `integrate`, `verify`, `complete`:

1. Apply 2-tier parallel isolation (Tier A `owned_paths` + serialized shared manifests, or Tier B `git worktree` merge-train DAG for concurrent builds/tests/migrations) per [execution-protocol.md §3](../workflows/references/execution-protocol.md#3-parallel-subagent-delegation-and-2-tier-isolation). Serialize work sharing files, state, migrations, or irreversible boundaries.
2. Pass each worker the request, accepted decisions, evidence, ownership boundary, and expected output; keep inapplicable conditional phases visible as skipped.
3. Maintain a schema-validated checkpoint ledger ([checkpoint-ledger.schema.json](../standards/checkpoint-ledger.schema.json); `npm run workflow:resolve -- --validate-handoff checkpoint --input - --format json`).
4. Before `complete`, run outer-loop gates and the mandatory Independent Read-Only Verifier ([execution-protocol.md §3.5](../workflows/references/execution-protocol.md#35-independent-read-only-verifier-separation); `VERIFIED`/`REJECTED` or `verifier_status: single_agent_cold_diff`).

## Failure and Recovery

Apply bounded self-healing (`max_iterations: 3`, fresh hypothesis/delta, duplicate-fingerprint circuit breaker) and honest rollback from [execution-protocol.md §4 & §6](../workflows/references/execution-protocol.md#4-bounded-self-healing-and-iteration-protocol). Preserve diagnostics and unrelated user edits; automatic byte-exact rollback applies only to transactional executables with owned snapshots. Never run destructive Git recovery to keep going.

## Completion Report

Report `resolver_mode`, `effort`, `verifier_status`, selected/skipped skills, workstream ownership (`owned_paths`/`worktree`), changed files, executed commands, verification evidence, rollback actions, schema-validated non-mutating Candidate Lessons ([candidate-lesson.schema.json](../standards/candidate-lesson.schema.json); `npm run workflow:resolve -- --validate-handoff lesson --input - --format json`), unresolved failures, and residual risk, closing with the 3-line receipt ([execution-protocol.md §8](../workflows/references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux)). Never claim completion while a required route, workstream, verifier check, or gate remains unresolved.
