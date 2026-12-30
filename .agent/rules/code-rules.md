---
trigger: always_on
id: code-rules
schema_version: 2.0.0
version: 5.2.0
type: governance
risk_tier: high
activation: always_on
canonical_topics: [source-mutation, verification, completion-evidence]
applies_to: [code-changes, configuration-changes, documentation-changes]
coordinates_with:
  skills: [code-craft, test-architect, problem-checker, code-constitution]
  workflows: [build, fix, validate, migrate]
  knowledge: []
last_reviewed: 2026-12-30
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
  - internal_ref: .agent/standards/candidate-lesson.schema.json
---

# Source Mutation and Verification

Apply on any repository file edit. Classify risk from behavior, ownership, reversibility, and blast radius — not line or file count. Shared execution semantics live in [execution-protocol.md](../workflows/references/execution-protocol.md).

## Before Mutation

1. Inspect target, callers, tests, config, and working tree; never assume absent docs exist or trust docs over source.
2. Resolve routes via [dynamic-skill-detection.md](dynamic-skill-detection.md) (`--auto-context`, `--effort`, `--scope`/`--changed-from`), pairing `code-craft`, `test-architect`, and `code-constitution` as declared. Follow JIT `load_mode: full` and lazy `load_mode: on_failure` loading (`execution-protocol.md` §2).
3. Establish owned files and preserve concurrent user edits; parallelize writes via Tier A (`owned_paths` + serialized shared manifests) or Tier B (`git worktree` merge-train) per `execution-protocol.md` §3.
4. Confirm only material ambiguity affecting behavior, data, authority, or public interfaces; otherwise state a scoped assumption. Define validation and recovery boundaries before high-risk writes.

## During Mutation

- Follow repo patterns and selected skill contracts (`code-craft` + domain skills); ask before expanding subsystems.
- Use structured parsers and declared local tooling (`recommended_commands[].argv`, `shell: false`).
- Cap retries at `max_iterations: 3` with a fresh hypothesis/delta and duplicate-fingerprint circuit breaker (`execution-protocol.md` §4).
- Never mask errors via broad catches, silent fallbacks, disabled checks, fake fixtures, stubs, or whole-file overwrites.
- Restrict external, production, network, deletion, and Git side effects to explicit [GEMINI.md](GEMINI.md) authority.

## Verification

- **Inner/Outer & Lazy Loops:** Run fast targeted inner-loop checks during edits and proportional outer-loop repo gates before completion (`test-architect`); run `load_mode: on_failure` auditors via `recommended_commands` and read `SKILL.md` only on failure/warning (`execution-protocol.md` §2).
- **Independent Verifier:** Required before completion on `risk_tier: critical`, `effort: deep`, `/autopilot`, `/migrate`, or auth/DDL edits (`VERIFIED`/`REJECTED` with `file:line` findings via `--validate-handoff verdict`, or `verifier_status: single_agent_cold_diff` when subagents are unavailable — `execution-protocol.md` §3.5).
- **Fail-Closed Taxonomy:** Report checks as `passed`, `failed`, `skipped`, `error`, or `timeout` per `execution-protocol.md` §5–§6. Missing required tooling, errors, timeouts, or zero-test runs in `mutation`/`verification`/`service`/`deployment` workflows are never passes; never impose inapplicable UI/SEO/perf/mobile/deploy checks.

## Completion Gate

- Account for every intended edit, preserve unrelated work, report inner/outer/verifier results, separate defects from config/exec errors, disclose skips and residual risk, and claim readiness only from direct evidence.
- Close non-advisory runs with the 3-line **Evidence-Bound Execution Receipt** (`execution-protocol.md` §8) grounded in read skills and observed exit codes.
- For verified reusable lessons, emit a schema-validated **Candidate Lesson** ([candidate-lesson.schema.json](../standards/candidate-lesson.schema.json), `npm run workflow:resolve -- --validate-handoff lesson --input - --format json`) and persist only via [auto-knowledge-ingest.md](auto-knowledge-ingest.md) (`/knowledge` or explicit `--apply`); otherwise skip cleanly without mutating `.agent/knowledge/`.
