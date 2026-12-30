---
id: plan
schema_version: 2.0.0
version: 5.1.0
description: Convert requirements into a repository-grounded architecture blueprint, ordered task breakdown, ownership map, risks, and executable acceptance gates without changing product code.
tier: core
kind: pipeline
execution_mode: advisory
effort_profiles: [ standard, deep ]
risk_tier: standard
triggers:
  - create an implementation plan
  - plan this project or refactor
  - break this feature into ordered tasks and milestones
  - design a technical blueprint before coding
  - sequence dependent engineering workstreams
negative_triggers:
  - start writing production code immediately
  - review an existing pull request diff
  - fix a single obvious typo or syntax error
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, process ]
skills:
  required:
    - id: system-design
      phases: [ architect ]
      capabilities: [ trade-off analysis ]
    - id: project-planner
      phases: [ decompose ]
      capabilities: [ task decomposition ]
  conditional:
    - id: idea-storm
      phases: [ discover ]
      capabilities: [ requirement elicitation ]
      when: [ ambiguous=true ]
    - id: smart-router
      phases: [ route ]
      capabilities: [ skill selection ]
      when: [ multi_domain=true ]
    - id: code-constitution
      phases: [ architect ]
      capabilities: [ change risk classification ]
      when: [ risk=critical, breaking_change=true ]
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /plan - Project Plan

Produce a decision-complete, repo-grounded Draft plan (ready for explicit user approval before `/build`, `/autopilot`, or `/migrate`) without editing product code.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- plan --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `system-design`, `project-planner`
- **Conditional:** `idea-storm`, `smart-router`, `code-constitution`

## Phases

1. **discover**: Inspect repo reality first; clarify only unobservable constraints, exclusions, and outcomes (`idea-storm` when `ambiguous=true`).
2. **architect**: Compare viable architectures, trade-offs, and rollback strategy. *(JIT load: `system-design`)*
3. **route**: Map required domain skills for multi-domain scopes.
4. **decompose**: Produce ordered workstreams with verified file paths, disjoint ownership, and observable acceptance gates. *(JIT load: `project-planner`)*
5. **complete**: Mark plan status as `DRAFT — PENDING APPROVAL`, listing assumptions, risks, and open decisions.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Advisory/read-only contract: verify every claim against inspected repository files; do not mutate product source or fabricate command passes.

## Completion Gate

- Every cited file path, script, or API was verified to exist (or explicitly labeled NEW).
- Every task defines disjoint ownership, dependencies, and an observable acceptance check.
- Zero product source code is modified; plan ends with explicit approval handoff.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
