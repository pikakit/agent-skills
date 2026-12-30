---
id: studio
schema_version: 2.0.0
version: 5.1.0
description: Search validated Studio design datasets to specify color palettes, typography pairings, accessible design tokens, and UI direction without faking visual verification.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ quick, standard ]
risk_tier: standard
triggers:
  - generate a design system palette and font pairing
  - search the Studio design dataset
  - recommend colors, typography, and visual style
  - define design tokens and component governance
  - create UI art direction before coding
negative_triggers:
  - implement backend API routes or database schemas
  - deploy an existing build to production
  - debug a runtime exception
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: studio
      phases: [ recommend, verify ]
      capabilities: [ design recommendation ]
      entrypoints: [ search, validate-data ]
    - id: design-system
      phases: [ specify, verify ]
      capabilities: [ define accessible tokens ]
      entrypoint: ux-audit
  conditional:
    - id: tailwind-kit
      phases: [ specify ]
      capabilities: [ compose maintainable utilities, configure Tailwind v4 ]
      when: [ styling=tailwind ]
    - id: react-pro
      phases: [ handoff ]
      capabilities: [ design component boundaries ]
      when: [ framework=react ]
    - id: nextjs-pro
      phases: [ handoff ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
    - id: ai-artist
      phases: [ assets ]
      capabilities: [ structure image prompts ]
      when: [ assets=image ]
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /studio - Design Intelligence

Combine deterministic Studio dataset lookups (`search` + `validate-data`) with 3-tier accessible design tokens and honest separation from rendered browser verification.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- studio --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `studio` [`search`, `validate-data`], `design-system` [`ux-audit`]
- **Conditional:** `tailwind-kit`, `react-pro`, `nextjs-pro`, `ai-artist`

## Phases

1. **scope**: Confirm product domain, audience, existing brand constraints, and target stack (checking Tailwind v3 vs v4 if applicable).
2. **recommend**: Query Studio datasets via `search` entrypoint (`--format json`) and preserve structured diagnostics. *(JIT load: `studio`)*
3. **specify**: Translate recommendations into 3-tier accessible tokens (Primitive→Semantic→Component) and governance rules. *(JIT load: `design-system`)*
4. **assets**: Draft structured image prompts only when `assets=image`.
5. **verify**: Verify Studio data integrity (`validate-data --root`) and run `ux-audit` on existing UI files when present. *(JIT load: `studio`, `design-system`)*
6. **handoff**: Provide stack-aligned implementation guidance when framework context is present.
7. **complete**: Report sources, generated token specs, and properties still requiring live browser visual verification.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Studio dataset query and integrity check succeed with zero silent fallbacks.
- Token hierarchy specifies light/dark contrast targets and respects detected styling framework version.
- Rendered contrast and visual polish claims remain explicitly deferred until live browser inspection.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
