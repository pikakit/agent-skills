---
id: knowledge
schema_version: 2.0.0
version: 5.1.0
description: Capture, promote, verify, supersede, compile, inspect status, query, lint, or graduate project knowledge under .agent/knowledge/ with schema validation, secret scanning, and atomic rollback.
tier: meta
kind: modes
execution_mode: mutation
effort_profiles: [ quick, standard ]
risk_tier: high
triggers:
  - capture a verified lesson into project knowledge
  - compile or reindex the knowledge wiki
  - check knowledge base health and staleness
  - query project knowledge or build an IDE context pack
  - promote a verified signal into an ADR or gotcha
  - generate a new skill package from mature knowledge patterns
negative_triggers:
  - record an unverified guess or hypothesis
  - write public README or user documentation only
  - implement product application features
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: knowledge-compiler
      phases: [ capture, promote, verify, supersede, compile, query ]
      capabilities: [ evidence capture, gated promotion, deterministic compilation, contextual retrieval, secret prefilter ]
      entrypoints: [ knowledge, secret-scan ]
    - id: knowledge-linter
      phases: [ lint ]
      capabilities: [ staleness detection, link integrity review ]
      entrypoint: lint
  conditional:
    - id: skill-generator
      phases: [ generate ]
      capabilities: [ skill package design ]
      when: [ operation=generate-skill ]
gates: [ scope, security, verification, completion ]
approval_gates:
  - before_phase: promote
    requires: Explicit user confirmation before promoting signals into authoritative `decision` or `invariant` artifacts.
  - before_phase: generate
    requires: Explicit user approval before generating a new skill package under `.agent/skills/`.
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /knowledge - Knowledge Maintenance

Dispatch a single explicit knowledge operation (read-only `status`/`query`/`context`/`lint` or `--apply` transactional `capture`/`promote`/`verify`/`supersede`/`compile`), running mandatory post-write `compile` and `knowledge-linter` checks.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- knowledge --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `knowledge-compiler` [`knowledge`, `secret-scan`], `knowledge-linter` [`lint`]
- **Conditional:** `skill-generator`

## Modes

- **capture**: Pipe structured `CaptureInput` JSON over stdin (`capture --input - --apply`) to persist immutable evidence + signal with embedded secret scan. *(JIT load: `knowledge-compiler`)*
- **promote**: Promote verified signals into durable `concept`, `gotcha`, `playbook`, `decision`, or `invariant` records. *(JIT load: `knowledge-compiler`)*
- **verify**: Re-verify an existing artifact (`verify <ID> --apply`) to refresh `last_verified` and `evidence[].verified_at` after re-checking evidence. *(JIT load: `knowledge-compiler`)*
- **supersede**: Atomically supersede an obsolete artifact (`supersede <OLD-ID> --by <NEW-ID> --apply`), linking `superseded_by`/`supersedes`. *(JIT load: `knowledge-compiler`)*
- **compile**: Deterministically derive `catalog.json`, `graph.json`, and `lexical-index.json` (plus synced `_index.md`/`_graph.md`) from Markdown (`--apply` or `--check`). *(JIT load: `knowledge-compiler`)*
- **query**: Read-only `status`, contextual `query`, or UTF-8 byte-bounded `context` pack conforming to `ide-context.schema.json`. *(JIT load: `knowledge-compiler`)*
- **lint**: Audit schemas, freshness, links, contradictions, evidence refs, and generated-artifact drift (mandatory after every write). *(JIT load: `knowledge-linter`)*
- **generate**: Create a reusable skill package only after explicit user approval and mature pattern evidence.

## Approval Gates (Hard Stop)

- Before **promote**: Explicit user confirmation before promoting signals into authoritative `decision` or `invariant` artifacts.
- Before **generate**: Explicit user approval before generating a new skill package under `.agent/skills/`.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.
- Writes run inside `knowledge-store.ts` byte-exact atomic transactions with `.knowledge.lock` and pre-/post-write secret scanning.

## Completion Gate

- Every persisted claim carries verifiable provenance, evidence refs, and passed embedded secret scanning.
- After any mutating mode (`capture`, `promote`, `verify`, `supersede`, `compile`), `compile --check` and `knowledge-linter` (`lint`) exit `0`.
- Read-only `status`/`query`/`context` modes mutate zero files and respect the UTF-8 byte budget.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
