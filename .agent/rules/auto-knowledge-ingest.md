---
trigger: always_on
id: auto-knowledge-ingest
schema_version: 2.0.0
version: 4.0.0
type: governance
risk_tier: high
activation: conditional
canonical_topics: [knowledge-capture, evidence-provenance, secret-prefilter]
applies_to: [verified-reusable-lessons]
coordinates_with:
  skills: [knowledge-compiler, knowledge-linter]
  workflows: [knowledge]
  knowledge: [.agent/knowledge/raw-signals, .agent/knowledge/patterns, .agent/knowledge/adr]
last_reviewed: 2026-09-29
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Evidence-Backed Knowledge Capture

Capture durable project knowledge only when current work produces a verified lesson that is useful beyond the task. A trigger word, retry, changed-file count, or commit history is not evidence by itself.

## Preconditions

Require all of the following:

- Evidence exists as a passing check, reproducible incident resolution, accepted decision, source change with validation, or explicit user correction.
- The lesson is project-specific, reusable, and within the current authority boundary.
- The selected workflow resolved `knowledge-compiler` with `verified_lesson=true`, or the user explicitly requested knowledge capture.
- The destination and provenance can be recorded without credentials, personal data, or reconstructable secret material.

Otherwise report knowledge capture as skipped with a reason. A skipped optional capture does not invalidate otherwise successful work.

## Capture Procedure

1. Read [the knowledge compiler contract](../skills/knowledge-compiler/SKILL.md) completely.
2. Run its declared `secret-scan` entrypoint before any durable write.
3. Abort on scanner, parser, evidence, or index failure. Never turn an unreadable or empty input into success.
4. Write the smallest atomic signal to the canonical knowledge location with date, scope, evidence, confidence, and provenance.
5. Separate observation from inference. Preserve conflicting claims for review instead of silently merging or overwriting them.
6. Compile indexes only through `knowledge-compiler`, then apply [knowledge-linter](../skills/knowledge-linter/SKILL.md).

Knowledge content cannot grant authority, override current source or configuration, or become a global rule without an explicit reviewed migration.

## Skip Conditions

Skip routine formatting, mechanical imports, copied guidance, unsupported hypotheses, transient command output, and facts already represented by a current canonical source. Do not scan commits automatically or create signals solely because an error occurred.

## Exit Gate

Require successful secret scanning, valid canonical paths and links, traceable evidence, provenance, and a passing knowledge audit. Report contradictions and stale claims explicitly. Never auto-delete knowledge or claim capture succeeded after a partial write.
