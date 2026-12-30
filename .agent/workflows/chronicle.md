---
id: chronicle
schema_version: 2.0.0
version: 5.1.0
description: Author or update README files, API docs, changelogs, and ADRs grounded in repository source code with validated links and examples.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ quick, standard ]
risk_tier: standard
triggers:
  - write project documentation
  - generate a README
  - record an architecture decision
  - update API reference or changelog docs
  - document how this module works
negative_triggers:
  - write persuasive marketing landing copy only
  - change product application logic
  - capture or lint internal .agent/knowledge signals
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: doc-templates
      phases: [ author ]
      capabilities: [ README structure ]
  conditional:
    - id: knowledge-linter
      phases: [ verify ]
      capabilities: [ link integrity review ]
      when: [ artifact=knowledge ]
      entrypoint: lint
      load_mode: on_failure
    - id: copywriting
      phases: [ author ]
      capabilities: [ claim review ]
      when: [ audience=public ]
    - id: api-architect
      phases: [ author, verify ]
      capabilities: [ contract design ]
      when: [ document=api ]
      entrypoint: api-audit
      load_mode: on_failure
    - id: system-design
      phases: [ author ]
      capabilities: [ architecture decision records ]
      when: [ document=adr ]
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /chronicle - Documentation

Produce concise, evidence-traced documentation without modifying application runtime logic or inventing APIs, metrics, or guarantees.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- chronicle --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `doc-templates`
- **Conditional:** `knowledge-linter` [`lint`, lazy], `copywriting`, `api-architect` [`api-audit`, lazy], `system-design`, `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm audience, document types, authoritative source files, and doc-only edit boundary.
2. **author**: Write or update documentation directly traceable to verified source and config. *(JIT load: `doc-templates`)*
3. **verify**: Validate local links, API contracts (`api-audit`), fenced blocks, and commands (`validate:docs`; `knowledge-linter` for `.agent/knowledge`).
4. **complete**: List changed documentation files and any remaining evidence gaps.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Every documented command, path, API, and behavior matches inspected repository files.
- Local Markdown links, code fences, and examples validate cleanly with zero product-code side effects.
- Changed documentation paths are listed explicitly.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
