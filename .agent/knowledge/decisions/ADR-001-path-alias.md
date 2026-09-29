---
id: ADR-001
schema_version: 1.0.0
kind: decision
title: Introduce path aliases only with resolver parity
status: proposed
implementation_status: planned
scope:
  workspace: agent-skill-kit
  components: [typescript-tooling]
  languages: [typescript]
claim: Path aliases may replace deep relative imports only after TypeScript, runtime, test, and bundler resolution are configured and verified together.
evidence:
  - type: repo_file
    ref: tsconfig.json
    result: contradicts
    verified_at: 2026-09-29T00:00:00Z
    note: The current compiler configuration defines neither baseUrl nor paths.
provenance:
  type: historical_migration
  refs: [tsconfig.json]
confidence: high
valid_when:
  - field: language
    operator: equals
    value: typescript
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# ADR-001: Introduce Path Aliases Only with Resolver Parity

## Context

Deep relative imports can make directory moves expensive. Aliases can improve readability, but an alias understood only by the IDE creates builds that type-check differently from their runtime or bundler.

The current repository uses relative imports and does not define `baseUrl` or `paths` in `tsconfig.json`. The former document therefore described a desired state as if it were already enforced.

## Decision

This proposal is not implemented. A future alias migration must configure every active resolver, migrate imports mechanically, and demonstrate typecheck, tests, and runtime execution before the policy can become accepted.

Barrel files are not required by this proposal. They should be introduced only where they do not create circular dependencies or hide ownership boundaries.

## Consequences

- Current relative imports remain valid.
- IDE acceptance alone is not implementation evidence.
- Moving directories may still require import updates until the proposal passes its verification gate.
- An accepted revision must cite the exact configuration and regression tests that prove resolver parity.
