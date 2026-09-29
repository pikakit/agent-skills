---
id: CON-001
schema_version: 1.0.0
kind: concept
title: TypeScript import resolution follows configured resolvers
status: verified
scope:
  workspace: agent-skill-kit
  components: [typescript-tooling]
  languages: [typescript]
claim: An import strategy is valid only when TypeScript and every execution or bundling resolver agree; this repository currently uses relative imports without path aliases.
evidence:
  - type: repo_file
    ref: tsconfig.json
    result: supports
    verified_at: 2026-09-29T00:00:00Z
  - type: repo_file
    ref: .agent/knowledge/decisions/ADR-001-path-alias.md
    result: supports
    verified_at: 2026-09-29T00:00:00Z
provenance:
  type: repository_verification
  refs: [tsconfig.json, .agent/knowledge/decisions/ADR-001-path-alias.md]
confidence: high
valid_when:
  - field: language
    operator: equals
    value: typescript
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# TypeScript Import Resolution Follows Configured Resolvers

## Overview

TypeScript, Node.js, test runners, and bundlers can resolve modules differently. An IDE resolving an alias is not evidence that deployed code can resolve it.

The current `tsconfig.json` uses Node16 module resolution and defines neither `baseUrl` nor `paths`. Relative imports are therefore the verified repository convention. Path aliases remain a proposal in ADR-001.

## Practical Rules

1. Check the actual compiler and runtime configuration before changing imports.
2. Avoid barrel files when they create cycles or hide component ownership.
3. Validate a migration with typecheck, tests, and representative runtime execution.
4. Treat generated declaration order and build graphs as separate concerns from import syntax.

## Related Decision

- [ADR-001: Introduce path aliases only with resolver parity](../decisions/ADR-001-path-alias.md)
