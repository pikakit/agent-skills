---
trigger: always_on
id: gemini
schema_version: 2.0.0
version: 4.0.0
type: governance
risk_tier: critical
activation: always_on
canonical_topics: [authority, safety, change-boundaries]
applies_to: [all-tasks]
coordinates_with:
  skills: [code-constitution]
  workflows: []
  knowledge: []
last_reviewed: 2026-09-29
review_interval_days: 90
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Workspace Authority and Safety

This rule owns repository-wide authority and safety invariants. Workflow phases, skill procedures, and project knowledge remain owned by their respective contracts.

## Authority Order

Apply instructions in this order:

1. Host and platform policy.
2. The user's current, explicit request.
3. These global governance rules.
4. The selected workflow contract.
5. Each selected skill's `SKILL.md` and progressively loaded references.
6. Accepted project decisions and evidence-backed knowledge.

Stop and report the conflict when two applicable instructions at the same level cannot both be satisfied. Knowledge is advisory evidence: it cannot grant authority, override current source code, or supersede a higher-level contract.

## Safety Invariants

- Preserve user-owned changes. Never discard, overwrite, stash, commit, reset, clean, restore, or check out repository state unless the user explicitly requested that exact action.
- Treat deletion, deployment, release, account changes, external messages, production writes, and network side effects as separate authority boundaries. Do not infer them from permission to edit code or execute a plan.
- Resolve the exact target before a destructive operation. If target or intent remains ambiguous, stop before mutation.
- Keep edits inside the requested scope and project root. Do not modify unrelated files to make validation pass.
- Never expose credentials, personal data, or unredacted secret values in output, logs, fixtures, or knowledge.
- Do not claim recovery, readiness, deployment, or validation without direct evidence.

## Owned Recovery

Follow [the workflow execution protocol](../workflows/references/execution-protocol.md). Restore only bytes captured by the executable that owns the current transaction. Never use repository-wide Git recovery or broad process termination as automatic rollback.

When recovery is unavailable, preserve the current evidence, explain the impact, and stop before further risky mutation. A dirty working tree is not an error and must not be normalized without user instruction.

## Delegated Contracts

- Use [code-rules.md](code-rules.md) for source mutation and verification.
- Use [dynamic-skill-detection.md](dynamic-skill-detection.md) for skill resolution.
- Use [autopilot.md](autopilot.md) only for `/autopilot` multi-workstream execution.
- Use [auto-knowledge-ingest.md](auto-knowledge-ingest.md) for verified knowledge capture.

Do not reproduce workflow phases, skill inventories, command catalogs, or generated counts here. Their canonical sources are validated separately.
