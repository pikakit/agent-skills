---
name: context-engineering
description: This skill should be used when the user asks to reduce agent context, design memory boundaries, or improve retrieval and handoff quality.
metadata:
  id: context-engineering
  schema_version: "2.0.0"
  type: knowledge
  category: agentic
  risk_tier: standard
  version: "3.9.224"
  author: pikakit
  triggers: ["reduce agent context usage", "design an agent memory strategy", "improve multi-agent handoffs"]
  negative_triggers: ["optimize application runtime memory", "summarize a single document", "implement an unrelated feature"]
  coordinates_with: [lifecycle-orchestrator, system-design, knowledge-compiler]
  capabilities: ["context budget design", "retrieval boundary design", "handoff specification"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Context Engineering

Minimize working context while preserving decisions, ownership boundaries, verification evidence, and unresolved risks across long-horizon runs and multi-workstream handoffs.

## Compaction-Resilient Checkpoint Ledger

Maintain a concise in-session checkpoint ledger ahead of context compaction and during long-horizon runs (`timeout_minutes >= 60`) with these six required fields:

- `objective`: active goal and scope boundary.
- `accepted_decisions`: confirmed architectural, interface, and policy choices.
- `owned_paths`: active workstream path assignments and serialized shared manifests.
- `executed_checks`: commands run and exact 5-state outcomes (`passed`, `failed`, `skipped`, `error`, `timeout`).
- `residual_risks`: unresolved failures, skipped checks, and open constraints.
- `next_action`: exact immediate step a cold reader can execute next.

## Workstream Handoff Packet

When delegating an isolated workstream, pass a minimal, self-contained handoff packet:

- `original_request`: verbatim user objective and non-negotiable constraints.
- `decisions_made`: accepted choices and invariants already settled upstream.
- `owned_paths`: strictly disjoint writable paths (or worktree) and forbidden shared manifests.
- `frozen_interfaces`: locked types, contracts, and APIs the workstream must honor.
- `verification_commands`: exact inner-loop checks required before returning.

## Non-Mutating Candidate Lesson Boundary

- Non-`/knowledge` workflows (including read-only workflows) must **never** assume `verified_lesson=true` at Phase 0 or mutate `.agent/knowledge/` directly.
- When a verified reusable lesson emerges, emit a structured **Candidate Lesson** block (`claim`, `evidence_ref`, `scope`, `provenance`, `confidence`) in the completion report.
- Persist accepted lessons only through `/knowledge` (or explicit `--apply` authorization) by piping JSON over stdin (`npm run knowledge -- capture --input - --apply --format json` → `npm run knowledge -- compile --apply --format json` → `knowledge-linter`).

## Boundaries

- Apply Just-In-Time (JIT) loading: read each selected skill's `SKILL.md` only before its first active phase and load `rules/` progressively.
- Preserve security constraints, redact secrets/PII, and never treat model context windows as fixed constants.
- Route system topology to `system-design` and durable knowledge persistence to `knowledge-compiler`.

Read [rules/engineering-spec.md](rules/engineering-spec.md) for checkpoint reduction rules, handoff verification, and acceptance gates.
