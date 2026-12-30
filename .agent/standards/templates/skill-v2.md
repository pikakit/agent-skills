---
name: example-skill
description: "Concise domain guidance for a focused engineering capability. Use when solving concrete tasks in this domain. Do not use for unrelated stacks or general ad-hoc requests."
metadata:
  id: example-skill
  schema_version: "2.0.0"
  type: knowledge
  category: quality
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["concrete user trigger one", "concrete user trigger two", "concrete user trigger three"]
  negative_triggers: ["explicit out-of-scope task one", "explicit out-of-scope task two"]
  coordinates_with: []
  capabilities: ["primary capability one", "primary capability two"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Example Skill

State the domain objective in one concrete sentence focused on measurable engineering outcomes.

## Core Mental Model

1. **Primary Invariant**: State the non-negotiable engineering principle and the concrete failure prevented.
2. **Version / Environment Check**: Inspect repository manifests (`package.json`, lockfiles, config) before selecting APIs or patterns.
3. **Boundary Discipline**: Clarify ownership between layers (client vs. server, build vs. runtime, spec vs. implementation).

## Workflow

1. Inspect existing repository versions, conventions, and constraints before editing.
2. Load only the rules in `rules/` matching the active task concern.
3. Implement the smallest change that satisfies correctness, security, and maintainability invariants.
4. Verify with repository-local checks (typecheck, lint, tests, or profiling) and report exact evidence.

## LLM Red Flags

- State concrete anti-patterns models commonly hallucinate or default to in this domain.
- Call out silent failure modes, deprecated APIs, and missing edge-case validation.

## Resource Map

Load only the rules matching the active task; link to the compiled `AGENTS.md` manifest once generated.

| Area | Rules |
|---|---|
| **Core** | `rules/example-rule.md` (replace with relative link to each real rule file) |

## Boundaries

- Route adjacent domain work to the appropriate sibling skill rather than duplicating its rules here.
