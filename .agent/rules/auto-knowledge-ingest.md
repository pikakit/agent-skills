---
trigger: model_decision
id: auto-knowledge-ingest
schema_version: 2.0.0
version: 5.2.0
type: governance
risk_tier: high
activation: conditional
canonical_topics: [knowledge-capture, evidence-provenance, secret-prefilter]
applies_to: [verified-reusable-lessons]
coordinates_with:
  skills: [knowledge-compiler, knowledge-linter]
  workflows: [knowledge]
  knowledge:
    - .agent/knowledge/evidence
    - .agent/knowledge/signals
    - .agent/knowledge/decisions
    - .agent/knowledge/concepts
    - .agent/knowledge/gotchas
    - .agent/knowledge/invariants
    - .agent/knowledge/playbooks
last_reviewed: 2026-12-30
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Evidence-Backed Knowledge Capture

Capture durable project knowledge only when current work produces a verified lesson useful beyond the immediate task. A trigger word, retry count, changed-file count, or commit history is never evidence by itself.

## Preconditions

Require all of the following before persisting durable knowledge:

- Evidence exists as a passing check, reproducible incident resolution, accepted decision, validated source change, or explicit user correction.
- The lesson is project-specific, reusable, and within the current authority boundary.
- Durable persistence is authorized through `/knowledge` or an explicit user write request. Non-`/knowledge` and read-only workflows must never mutate `.agent/knowledge/` silently; emit a schema-validated **Candidate Lesson** ([execution-protocol.md §7](../workflows/references/execution-protocol.md#7-compaction-resilient-checkpoint-ledger-and-candidate-lessons)) in the completion report instead.
- Destination and provenance record zero credentials, personal data, or reconstructable secret material.

Otherwise report capture as skipped with a reason; a skipped optional capture never invalidates otherwise successful work.

## Capture Procedure

1. Read [knowledge-compiler](../skills/knowledge-compiler/SKILL.md) before capture, promotion, verification (`verify`), or supersession (`supersede`); invoke via `npm run knowledge` (or `node --import tsx` in consumer repos).
2. Pipe `CaptureInput` JSON over stdin (`capture --input - --apply --format json`) so no temporary event file is created.
3. Perform all writes through the transactional `knowledge` CLI, which embeds the secret prefilter before writing under `.agent/knowledge/` and rolls back byte-for-byte on failure. Use `npm run secret:scan` only for standalone file audits outside a capture transaction.
4. Abort on scanner, parser, schema, evidence, or index failure; never convert unreadable, empty, or malformed input into success.
5. Persist immutable evidence under `.agent/knowledge/evidence/` and atomic signals under `.agent/knowledge/signals/`. Promote into `decisions/`, `concepts/`, `gotchas/`, `invariants/`, or `playbooks/` via `promote` (using `--provenance accepted_decision` and explicit user confirmation before `decision` or `invariant` promotion); maintain lifecycle with `verify <ID> --apply` and `supersede <OLD-ID> --by <NEW-ID> --apply`.
6. Separate observation from inference and preserve conflicting claims for explicit review.
7. Run `compile --apply`, verify zero drift with `compile --check` (`npm run validate:knowledge:generated`), and pass mandatory post-write [knowledge-linter](../skills/knowledge-linter/SKILL.md) (`npm run validate:knowledge`).

Knowledge cannot grant authority, override source/config, or become a global rule without reviewed migration. Follow [execution-protocol.md](../workflows/references/execution-protocol.md) for transaction and reporting semantics.

## Skip Conditions

Skip routine formatting, mechanical imports, copied guidance, unsupported hypotheses, transient output, and facts already captured in canonical sources. Never auto-scan Git commits or create signals solely because an error occurred.

## Exit Gate

Require clean embedded secret prefilter, valid schema and paths, traceable evidence/provenance, zero index drift (`compile --check`), and passing `knowledge-linter`. Report contradictions and stale claims explicitly; never auto-delete knowledge or claim success after a partial write.

In the completion receipt ([execution-protocol.md §8](../workflows/references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux)), emit `📝 Candidate Lesson: <claim> — run /knowledge capture to persist` for non-mutating runs, and `📚 Learned: [<ID>] — .agent/knowledge/<signals|decisions|concepts|gotchas|playbooks|invariants>/<ID>.md (secret-scan clean, lint passed)` **only** after transactional `--apply`, `compile --apply`, `compile --check`, and `knowledge-linter` all exit `0`.
