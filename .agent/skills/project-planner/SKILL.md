---
name: project-planner
description: This skill should be used when the user asks to plan a multi-step feature, decompose a refactor, sequence dependent work, or define implementation acceptance criteria.
metadata:
  id: project-planner
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["plan a multi-step feature", "decompose a refactor", "sequence dependent work", "define implementation acceptance criteria"]
  negative_triggers: ["apply a trivial edit", "answer a factual question", "report task progress"]
  coordinates_with: [idea-storm, smart-router, test-architect]
  capabilities: ["task decomposition", "dependency mapping", "risk planning", "acceptance design"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Project Planner

Produce a concise, repository-grounded execution plan with frozen interfaces, disjoint ownership, explicit approval gates, and risk-mapped acceptance criteria aligned with the v5 execution protocol and autopilot contract.

## Workflow

1. Inspect verified repository files, manifests, callers, tests, and active constraints without requiring absent repository documents.
2. Resolve only material ambiguities that change behavior, public interfaces, data handling, cost, or authority; state scoped assumptions explicitly.
3. Freeze cross-workstream interfaces and shared contracts before parallel implementation workstreams begin.
4. Decompose work into acyclic, independently verifiable workstreams with a strictly disjoint `owned_paths` matrix (or isolated worktrees) and explicit serialization for shared manifests (`package.json`, lockfiles, `tsconfig.json`, generated indexes, database schemas, migrations, and shared barrel exports).
5. Declare blast-radius boundaries, the hard pre-`execute` approval gate (plus gates before destructive, DDL, release, or high-authority operations), and ownership-scoped recovery boundaries.
6. Map acceptance checks proportionally to risk across inner-loop (fast per-workstream checks) and outer-loop (integrated repository suite, security, and domain audits) verification gates.

## LLM Red Flags

- Assigning overlapping `owned_paths` to parallel mutating workstreams instead of disjoint paths or isolated worktrees.
- Letting parallel writers edit shared manifests (`package.json`, lockfiles, `tsconfig.json`, schemas, migrations, barrel exports) concurrently instead of serializing them.
- Omitting the hard pre-`execute` approval gate before autonomous multi-workstream writes, DDL migrations, or external releases.
- Inventing unauthorized persistent state stores, absent mandatory docs (`CODEBASE.md`, `ARCHITECTURE.md`), or unverified file paths.
- Planning automatic destructive Git reverts (`git reset --hard`, `git clean`) over manual user diffs instead of ownership-scoped recovery.
- Treating skipped optional checks or missing tools as passing acceptance gates, or omitting outer-loop integration verification.

## Plan Quality & Resources

Present the structured plan inline or at an explicitly requested artifact path (marked `DRAFT — PENDING APPROVAL` before execution). Every workstream names verified paths, dependencies, frozen interfaces, risks, and observable verification commands.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Planning preconditions, ownership-matrix rules, rollback boundaries, and exit criteria.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
