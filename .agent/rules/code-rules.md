---
trigger: always_on
id: code-rules
schema_version: 2.0.0
version: 4.0.0
type: governance
risk_tier: high
activation: always_on
canonical_topics: [source-mutation, verification, completion-evidence]
applies_to: [code-changes, configuration-changes, documentation-changes]
coordinates_with:
  skills: [code-craft, problem-checker]
  workflows: [build, fix, validate]
  knowledge: []
last_reviewed: 2026-09-29
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Source Mutation and Verification

Apply this rule whenever a task changes repository files. Classify risk from behavior, ownership, reversibility, and affected systems rather than line count or file count.

## Before Mutation

1. Inspect the target, its callers, tests, configuration, and current working-tree state as needed to establish scope.
2. Resolve applicable workflow and skill contracts through [dynamic-skill-detection.md](dynamic-skill-detection.md).
3. Identify files owned by the task. Preserve overlapping user edits and unrelated changes.
4. Confirm material ambiguity only when different answers would change behavior, data, authority, or public interfaces. Otherwise make a scoped assumption and state it.
5. For high-risk or hard-to-reverse work, define validation and owned rollback before writing.

Do not require repository documents that are absent. Treat documentation as evidence only after confirming it exists and remains consistent with source and configuration.

## During Mutation

- Follow existing project patterns and the selected skill instructions.
- Keep changes within the declared ownership boundary. Ask before expanding into a materially different subsystem.
- Use structured parsers for structured data and local, declared tooling for execution.
- Do not hide errors with broad catches, silent fallback, disabled checks, fake fixtures, or stub success.
- Do not overwrite a whole file merely to avoid understanding concurrent edits.
- Apply external, production, network, deletion, and Git side effects only with explicit authority under [GEMINI.md](GEMINI.md).

## Verification

Choose checks from the changed behavior and repository configuration. Run the narrowest relevant checks first, then broader gates when blast radius requires them.

Use these statuses consistently: `passed`, `failed`, `skipped`, `error`, and `timeout`.

- `passed`: the check executed and met its contract.
- `failed`: the check executed and found a defect.
- `skipped`: an optional or inapplicable check did not execute, with a reason.
- `error`: configuration, spawn, read, or required-tool failure.
- `timeout`: the bounded operation exceeded its deadline.

Missing required tooling, an operational error, timeout, or zero applicable executed checks is incomplete, never a pass. Optional tooling that is not configured must remain visible as `skipped/not_configured`. Follow [the shared execution protocol](../workflows/references/execution-protocol.md) for exit and rollback semantics.

Do not impose browser, accessibility, SEO, performance, mobile, or deployment checks unless the changed surface and selected workflow make them applicable.

## Completion Gate

Before reporting completion:

- Account for every intended file change and preserve unrelated work.
- Report commands executed and their outcomes.
- Distinguish defects from configuration or execution errors.
- Disclose skipped checks and residual risk.
- Claim readiness only for properties directly demonstrated by evidence.
- Route a reusable verified lesson through [auto-knowledge-ingest.md](auto-knowledge-ingest.md); otherwise skip knowledge capture without fabricating a signal.
