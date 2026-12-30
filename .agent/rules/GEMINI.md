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
last_reviewed: 2026-12-30
review_interval_days: 90
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Workspace Authority and Safety

Owns repository-wide authority and safety invariants; workflows, skills, and knowledge own their respective contracts.

## Authority Order

1. Host and platform policy.
2. User's current, explicit request.
3. Global governance rules.
4. Selected workflow contract.
5. Selected skill `SKILL.md` and on-demand `rules/`.
6. Accepted project decisions and evidence-backed knowledge.

Stop and report same-level conflicts. Knowledge is advisory evidence only — it never grants authority or overrides source or higher contracts.

## Safety Invariants

- Preserve user edits: never discard, overwrite, stash, commit, reset, clean, restore, or check out repo state unless explicitly requested.
- Deletion, deploy, release, account changes, external messaging, production writes, and network side effects are separate authority boundaries — never infer them from code-edit or plan approval.
- Resolve exact targets before destructive actions; stop on ambiguity.
- Stay within requested scope and project root; never edit unrelated files to make checks pass.
- Never expose credentials, PII, or unredacted secrets in output, logs, fixtures, or knowledge.
- Never claim recovery, readiness, deployment, or validation without direct evidence.

## Owned Recovery

Follow [execution-protocol.md](../workflows/references/execution-protocol.md) §6. Restore only bytes snapshotted by the owning transactional executable; never run repo-wide Git recovery or broad process kills. If recovery is unavailable, preserve evidence, explain impact, and stop. A dirty working tree is not an error.

## Delegated Contracts

- [code-rules.md](code-rules.md) (`always_on`): mutation, verification, completion.
- [dynamic-skill-detection.md](dynamic-skill-detection.md) (`always_on`): 3-tier workflow/skill resolution.
- [autopilot.md](autopilot.md) (`model_decision`): `/autopilot` multi-workstream governance.
- [auto-knowledge-ingest.md](auto-knowledge-ingest.md) (`model_decision`): evidence-backed knowledge capture.

Do not duplicate workflow phases, skill lists, command catalogs, or generated counts here.
