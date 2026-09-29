---
trigger: always_on
id: autopilot
schema_version: 2.0.0
version: 4.0.0
type: governance
risk_tier: high
activation: conditional
canonical_topics: [multi-workstream-authority, workstream-ownership, autopilot-boundaries]
applies_to: [autopilot-workflow]
coordinates_with:
  skills: [lifecycle-orchestrator, smart-router, project-planner, execution-reporter]
  workflows: [autopilot]
  knowledge: []
last_reviewed: 2026-09-29
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/workflow.schema.json
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Autopilot Governance

Apply this rule only when the selected workflow is [`/autopilot`](../workflows/autopilot.md). The workflow descriptor owns its routes, phases, gates, and completion contract; this rule defines the authority boundary for multi-workstream execution.

## Activation and Authority

Use `/autopilot` for a user-approved implementation with multiple independent workstreams. Do not activate it for analysis-only requests or a small isolated edit.

Approval authorizes execution only within the agreed plan and repository scope. It does not implicitly authorize deletion, deployment, release, account changes, external communication, production writes, network access, Git history changes, or unrelated cleanup.

Continue without repeated confirmation while implementation remains within that authority. Stop when:

- the user pauses or changes the request;
- a required route or tool cannot be resolved;
- a material decision would change behavior, public interfaces, data handling, cost, or authority;
- safe progress requires an out-of-scope or destructive action;
- verification produces an unresolved error or timeout; or
- all completion gates have been satisfied.

## Canonical Skill Set

Resolve the workflow before execution. Its required governance skills are:

- `smart-router` for skill selection;
- `project-planner` for dependency and ownership planning;
- `lifecycle-orchestrator` for phase orchestration and integration;
- `execution-reporter` for progress and final status.

Invoke conditional domain skills only when observed context satisfies the workflow route. Missing required capability, descriptor, or entrypoint is a configuration error. Do not invent substitute agents, roles, metrics, state stores, or commands.

## Seven-Phase Contract

Follow the canonical sequence: `route`, `plan`, `design`, `execute`, `integrate`, `verify`, `complete`.

1. Assign each workstream a non-overlapping file or subsystem boundary.
2. Record dependencies and integrate in dependency order.
3. Pass the original request, accepted decisions, relevant evidence, ownership, and expected output to each workstream.
4. Keep conditional phases visible as skipped when they do not apply.
5. Validate the integrated repository, not only isolated workstream output.

Parallelism is an execution choice, not a requirement. Serialize work that shares files, state, migrations, or an irreversible boundary.

## Failure and Recovery

Use bounded retries only when the cause is understood and another attempt can change the outcome. Preserve diagnostics from every failed or timed-out operation. Roll back only from an owned byte-exact snapshot as required by [the shared execution protocol](../workflows/references/execution-protocol.md). Never exhaust a fixed retry ladder or run destructive Git recovery merely to continue autonomously.

## Completion Report

Report selected and skipped skills, workstream ownership, changed files, commands, verification evidence, rollback actions, unresolved failures, and residual risk. Do not claim readiness or plan completion while a required route, workstream, or gate remains unresolved.
