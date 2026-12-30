---
id: game
schema_version: 2.0.0
version: 5.1.0
description: Design and implement 2D, 3D, WebGL, mobile, PC, VR, or multiplayer games with deterministic core loops, explicit asset pipelines, and measured frame budgets.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: high
triggers:
  - build a game
  - implement a game mechanic or game loop
  - create a multiplayer game prototype
  - build a 2D or 3D browser or mobile game
  - design physics, shaders, or game audio
negative_triggers:
  - build a standard SaaS web application
  - generate a standalone marketing image only
  - deploy a backend microservice only
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 90
side_effects: [ read, write, process ]
skills:
  required:
    - id: game-development
      phases: [ design, implement, verify ]
      capabilities: [ fixed-timestep simulation, 2D/3D and WebGPU rendering, authoritative multiplayer, audio mobile and XR budgets ]
    - id: test-architect
      phases: [ verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: security-scanner
      phases: [ verify ]
      capabilities: [ risk-triage ]
      when: [ multiplayer=true ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: ai-artist
      phases: [ assets ]
      capabilities: [ structure image prompts ]
      when: [ assets=art ]
    - id: media-processing
      phases: [ assets ]
      capabilities: [ media tool selection ]
      when: [ assets=art, assets=audio ]
    - id: perf-optimizer
      phases: [ verify ]
      capabilities: [ establish performance baselines ]
      when: [ performance=true ]
    - id: typescript-expert
      phases: [ implement, verify ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      min_effort: deep
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /game - Game Development

Keep fixed-timestep game loop invariants and platform frame budgets primary while loading focused game-development rules on demand.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- game --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `game-development`, `test-architect`
- **Conditional:** `security-scanner` [`security-audit`, lazy], `ai-artist`, `media-processing`, `perf-optimizer`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Define target platforms, dimension, core loop, frame-time budget, and headless test harness.
2. **design**: Specify mechanics, state simulation, and architecture before producing assets. *(JIT load: `game-development`)*
3. **implement**: Implement simulation, 2D/3D/WebGPU rendering, multiplayer authority, and platform budgets. *(JIT load: `game-development`)*
4. **assets**: Run art, audio, or media-processing pipelines only when requested.
5. **verify**: Verify deterministic simulation logic, multiplayer authority/security, and measured frame budgets. *(JIT load: `game-development`, `test-architect`)*
6. **complete**: Report playable simulation evidence, frame-time measurements, and untested platforms.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Core loop simulation passes deterministic automated tests (or explicit interactive playtest evidence).
- Multiplayer authority and platform constraints are verified without unmeasured FPS claims.
- Unsupported platforms and missing asset/engine tools are reported explicitly.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
