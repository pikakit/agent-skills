---
id: mobile
schema_version: 2.0.0
version: 5.1.0
description: Design, architect, implement, audit, and prepare iOS, Android, React Native, or Flutter mobile apps with touch-ergonomic, offline, and security gates.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: high
triggers:
  - build a mobile app
  - implement an iOS or SwiftUI feature
  - implement an Android or Kotlin feature
  - build a React Native or Flutter screen
  - audit mobile touch targets, safe areas, or PWA manifest
negative_triggers:
  - build a desktop-only web dashboard
  - create a static visual palette without mobile code
  - deploy a backend API only
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 90
side_effects: [ read, write, process ]
skills:
  required:
    - id: mobile-developer
      phases: [ architecture, implement ]
      capabilities: [ choose a mobile implementation path ]
    - id: mobile-design
      phases: [ design, verify ]
      capabilities: [ select platform interaction patterns ]
      entrypoint: mobile-audit
    - id: security-scanner
      phases: [ secure ]
      capabilities: [ risk-triage ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: test-architect
      phases: [ verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: cicd-pipeline
      phases: [ release ]
      capabilities: [ pipeline-design ]
      when: [ release=true ]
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
gates: [ scope, security, verification, completion ]
approval_gates:
  - before_phase: release
    requires: Explicit user confirmation before modifying signing keystores, provisioning profiles, bundle IDs, or submitting store metadata (and verify macOS host for iOS signing).
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /mobile - Mobile Development

Ground mobile framework, HIG/Material conventions, offline state, and store-signing boundaries in repository evidence without scaffolding over existing code.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- mobile --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `mobile-developer`, `mobile-design` [`mobile-audit`], `security-scanner` [`security-audit`, lazy], `test-architect`
- **Conditional:** `cicd-pipeline`, `perf-optimizer`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm supported OS platforms, framework (RN/Flutter/Native/PWA), host OS constraints, and release scope.
2. **design**: Specify touch targets, safe areas, navigation, gestures, and HIG/Material conventions. *(JIT load: `mobile-design`)*
3. **architecture**: Define lifecycle, offline storage, deep links, and native bridge boundaries. *(JIT load: `mobile-developer`)*
4. **implement**: Implement using installed tooling without destructive scaffolding over cwd. *(JIT load: `mobile-developer`)*
5. **secure**: Audit secure token storage, WebView boundaries, deep links, and runtime permissions (`security-audit`). *(JIT load: `security-scanner`)*
6. **verify**: Run `mobile-audit`, unit/platform tests, and measured performance checks. *(JIT load: `mobile-design`, `test-architect`)*
7. **release**: Prepare signing and store configs only when explicitly approved and host-supported.
8. **complete**: Report verified platforms, simulator/device distinction, and unconfigured signing tools.

## Approval Gates (Hard Stop)

- Before **release**: Explicit user confirmation before modifying signing keystores, provisioning profiles, bundle IDs, or submitting store metadata (and verify macOS host for iOS signing).

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Supported OS platforms and test environment (unit vs. simulator vs. physical device) are clearly distinguished.
- `mobile-audit`, `security-audit`, and configured automated tests pass without unverified native-build claims.
- Signing/store operations ran only after explicit approval on a compatible host OS.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
