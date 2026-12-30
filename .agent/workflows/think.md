---
id: think
schema_version: 2.0.0
version: 5.1.0
description: Frame a high-stakes technical decision, compare at least three genuinely distinct alternatives (e.g., SQLite vs Postgres, monolith vs microservices), and recommend a reversible path.
tier: domain
kind: pipeline
execution_mode: advisory
effort_profiles: [ quick, standard ]
risk_tier: standard
triggers:
  - compare architecture options and trade-offs
  - help decide between technical approaches
  - analyze pros and cons of this technology choice
  - evaluate database, framework, or hosting alternatives
  - brainstorm architectural approaches before planning
negative_triggers:
  - implement the chosen option in code right now
  - fix a reproduced bug or failing test
  - run automated test suites
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, process ]
skills:
  required:
    - id: idea-storm
      phases: [ frame, options ]
      capabilities: [ option comparison ]
    - id: system-design
      phases: [ evaluate ]
      capabilities: [ trade-off analysis ]
  conditional: []
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /think - Decision Analysis

Separate verified facts, explicit assumptions, weighted criteria, distinct alternatives, and revisit triggers before handing off to `/plan`.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- think --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `idea-storm`, `system-design`

## Phases

1. **frame**: Define the decision, repo constraints, reversibility, and evidence gaps. *(JIT load: `idea-storm`)*
2. **options**: Generate at least three materially distinct options including the simplest baseline. *(JIT load: `idea-storm`)*
3. **evaluate**: Score options against explicit project criteria and sensitivity to key assumptions. *(JIT load: `system-design`)*
4. **complete**: State recommendation, confidence, disconfirming triggers, and handoff note for `/plan` when ready.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Advisory/read-only contract: verify every claim against inspected repository files; do not mutate product source or fabricate command passes.

## Completion Gate

- At least three materially distinct options (including simplest baseline) are evaluated on identical criteria.
- Observed repo facts are separated from assumptions and explicit revisit triggers are stated.
- Zero product source files are modified.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
