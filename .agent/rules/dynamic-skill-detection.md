---
trigger: always_on
id: dynamic-skill-detection
schema_version: 2.0.0
version: 5.2.0
type: governance
risk_tier: high
activation: always_on
canonical_topics: [skill-resolution, workflow-routing, capability-enforcement]
applies_to: [workflow-execution, skill-invocation]
coordinates_with:
  skills: [smart-router]
  workflows: [migrate]
  knowledge: []
last_reviewed: 2026-12-30
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/workflow.schema.json
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Workflow and Skill Resolution

Use [workflow.schema.json](../standards/workflow.schema.json) and [`.agent/catalog.json`](../catalog.json) as the single-read routing source across all 20 workflows (incl. `/migrate`). Never inject a skill from keyword similarity, stale inventory, or memory.

## Workflow Route

1. Select a workflow when positive triggers match and no negative trigger fits better (`npm run workflow:resolve -- --list --format json`, `--all --auto-context --format json`, `--schema`).
2. Collect only observed repo and request context; never fabricate context.
3. Resolve routes via the 3-tier strategy in [execution-protocol.md](../workflows/references/execution-protocol.md) §1: Tier 1 local `npm run workflow:resolve -- <workflow> --auto-context` (`--effort`, `--scope`, `--changed-from`, repeatable `--context key=value`), Tier 2 external kit CLI (`--project .`), or Tier 3 fail-closed `declarative_fallback` (frontmatter, `.agent/catalog.json`, manifests, synthetic parity `risk = risk_tier`, `timeout_long = timeout_minutes >= 60`).
4. Required routes are mandatory; unmatched conditionals report `skipped/condition_not_met`; effort-gated routes report `skipped/effort_below_minimum`.
5. Apply JIT `load_mode: full` and lazy `load_mode: on_failure` loading (`execution-protocol.md` §2).
6. Enforce declared capabilities and named entrypoints (`read_only`, `args_template`, `recommended_commands[].argv`, `shell: false`).

## Direct Skill Requests

Honor explicitly requested installed skills after reading `SKILL.md`; explain mismatches rather than silently substituting. Without a workflow, match triggers, negative triggers, capabilities, and platforms, using `smart-router` on overlap; `coordinates_with` never auto-invokes.

## Failure Contract

Exit `2` on unsupported `--effort` or missing/invalid required skill, capability, descriptor, or entrypoint in any tier. Never install deps implicitly, execute knowledge-only skills as commands, act on unread `load_mode: full` skills, or misreport skipped routes. Keep generated routing artifacts synced via repo audits.
