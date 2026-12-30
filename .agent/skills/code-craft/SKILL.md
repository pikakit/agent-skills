---
name: "code-craft"
description: "Implementation discipline for scoped, maintainable, verified code changes. Use when writing or refactoring production code. Do not use for review-only requests or architecture decisions without implementation."
metadata:
  id: "code-craft"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["implement code","refactor code","production change","maintainability"]
  negative_triggers: ["review only","architecture proposal only","visual design only"]
  coordinates_with: ["code-review","test-architect","typescript-expert","problem-checker"]
  capabilities: ["scope implementation changes","apply maintainability practices","define verification evidence"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Code Craft

Write scoped, readable, maintainable production code. Optimize for the next engineer debugging under pressure, not cleverness or speculative generality.

## Pre-Edit Discipline (Blast Radius First)

1. Inspect **importers**, **callers**, **types**, and **tests** before editing any module.
2. Follow existing repository conventions unless the task explicitly introduces a new pattern.
3. Keep diffs tight—never mix unrelated formatting or opportunistic refactors into a targeted change.
4. Update all affected dependents and tests together; preserve public interfaces unless breaking changes are explicitly approved.

## Core Principles

- **Clarity over cleverness**: prefer direct control flow over nested ternaries, dense pipelines, or implicit coercion.
- **Small cohesive functions**: one responsibility and one abstraction level (target 5–25 lines). Split parsing, policy, and I/O—without extracting trivial one-line wrappers.
- **Shallow nesting & early returns**: validate preconditions with guard clauses; keep nesting ≤ 2 levels.
- **Narrow signatures & pure core**: prefer 0–3 parameters (use a named options object beyond 3); avoid mutating caller inputs; push I/O to module edges.
- **Explicit boundaries & types**: validate untrusted inputs at boundaries, name magic constants, and use closed unions over conflicting boolean flags.
- **Avoid premature abstraction**: wait for 2–3 concrete uses (Rule of Three); a wrong shared abstraction costs more than small duplication.

## Naming & Comments

- **Variables**: state intent and units (`retryDelayMs`, not `d` or `tmp`).
- **Functions**: verb + noun (`parseInvoice`, `revokeSession`); **booleans**: predicates (`isExpired`, `canRetry`).
- **Comments**: explain **why** (invariants, external constraints, trade-offs)—never restate visible syntax.

## Anti-Patterns

| Avoid | Prefer |
|---|---|
| God functions mixing I/O, parsing, and policy | Small composable functions with I/O at edges |
| Deep `if/else` pyramids (3+ levels) | Early returns / guard clauses |
| Positional boolean flags (`save(u, true, false)`) | Named options or explicit functions |
| Silent `catch {}` or arbitrary fallback values | Explicit recovery, typed error, or contextual rethrow |
| Speculative abstractions for one caller | Minimal concrete implementation (YAGNI) |
| Drive-by formatting / scope creep | Focused diff matching acceptance criteria |

## Pre-Completion Check

Confirm: (1) requested behavior met with zero unintended drift, (2) failure/empty/cleanup paths handled, (3) all dependents and tests updated, (4) narrow checks + repo gate (typecheck, lint, tests) executed fresh and passing.

## Boundaries & Resources

Route review-only audits to `code-review`, test architecture to `test-architect`, complex type design to `typescript-expert`, and diagnostic sweeps to `problem-checker`.
- [rules/verification-scripts.md](rules/verification-scripts.md) — Repository validation script matrix, 5-state output handling, rollback boundaries, and exit gate.
- [AGENTS.md](AGENTS.md) — Compiled mandatory rule index.
