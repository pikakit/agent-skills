---
title: Context Reduction Gate
kind: process
impact: standard
tags: [context, retrieval, handoff]
applies_to: [context-engineering]
last_reviewed: "2026-12-30"
sources:
  - title: Claude context windows
    url: https://docs.anthropic.com/en/docs/build-with-claude/context-windows
---

# Context Reduction Gate

## Preconditions

- Identify the active workflow, phase, acceptance criteria, and runtime context limits without assuming universal token utilization thresholds.
- Separate authoritative instructions from repository evidence, volatile working state, and optional background.
- Identify prohibited data classes (credentials, tokens, unredacted PII) that must never enter handoffs, ledgers, or durable knowledge.

## Procedure

1. Load active skills Just-In-Time (JIT) before their first active phase and prune superseded intermediate tool output rather than preloading downstream skills upfront.
2. Maintain the v5 **Compaction-Resilient Checkpoint Ledger** (`objective`, `accepted_decisions`, `owned_paths`, `executed_checks`, `residual_risks`, `next_action`) ahead of context compaction and during long-horizon runs (`timeout_minutes >= 60`) without inventing unauthorized persistent state stores.
3. Isolate parallel workstreams using the v5 **Workstream Handoff Packet** (`original_request`, `decisions_made`, `owned_paths`, `frozen_interfaces`, `verification_commands`) so each worker has exact ownership and contract boundaries.
4. Enforce the **Non-Mutating Candidate Lesson Boundary**: never mutate `.agent/knowledge/` or write temporary event files during non-`/knowledge` workflows. Emit verified reusable lessons as structured Candidate Lesson blocks (`claim`, `evidence_ref`, `scope`, `provenance`, `confidence`) in completion reports, and route durable persistence exclusively through `/knowledge` (`npm run knowledge -- capture --input - --apply --format json` piped over stdin → `npm run knowledge -- compile --apply --format json` → `knowledge-linter` via `npm run validate:knowledge` and `npm run validate:knowledge:generated`).
5. Validate every reduced ledger or handoff packet with a cold-reader check: can the next action, ownership boundary, and provenance be reconstructed accurately without hidden context?

## Rollback

Restore the last complete in-session checkpoint ledger or handoff packet when reduction drops a constraint, source path, ownership boundary, unresolved risk, or decision record. Never reconstruct lost evidence from memory.

## Exit Gate

Pass when the reduced context fits runtime constraints, excludes secrets and PII, preserves all six Checkpoint Ledger fields (and all five Workstream Handoff Packet fields when delegating), honors the non-mutating Candidate Lesson boundary, and lets a cold reader execute `next_action` with traceable provenance.
