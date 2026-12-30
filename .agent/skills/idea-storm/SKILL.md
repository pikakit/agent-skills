---
name: idea-storm
description: This skill should be used when the user asks to clarify an ambiguous product idea, compare architecture options, discover hidden constraints, or frame an uncertain problem.
metadata:
  id: idea-storm
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["clarify an ambiguous product idea", "compare architecture options", "discover hidden constraints", "frame an uncertain problem"]
  negative_triggers: ["implement a fully specified change", "fix a narrow reproducible bug", "answer a factual question"]
  coordinates_with: [project-planner, system-design, api-architect]
  capabilities: ["requirement elicitation", "assumption testing", "option comparison", "decision framing"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Idea Storm

Reduce consequential uncertainty before planning or building. Separate reversible defaults from irreversible architectural forks so you ask only the 1–3 questions that genuinely change scope, design, cost, or risk.

## Ambiguity Triage: Ask vs. Proceed

| Decision Class | Characteristics | Action |
|---|---|---|
| **One-way door (Blocking)** | Public API contract, persistent data model, auth/tenancy boundary, billing/vendor lock-in, compliance/PII scope | **Stop and ask 1–3 concrete questions** with mutually exclusive options and trade-offs |
| **Two-way door (Reversible)** | Internal helper layout, local naming, default pagination size, easily swapped UI micro-detail | **Proceed with a sensible default**, state the assumption explicitly, and note how to change it later |
| **Repo-observable fact** | Framework, package manager, existing auth/DB stack, test runner | **Inspect the repo first**—never ask the user what code already answers |

## Workflow

1. **Ground in Observable Facts**: Inspect existing repo files and the user prompt; separate confirmed facts, constraints, assumptions, and open forks.
2. **Rank by Reversibility & Blast Radius**: Prune trivial preference questions; keep only forks that eliminate at least one candidate design path.
3. **Batch 1–3 Option-Backed Questions**: Present 2–3 concrete options per question with a recommended default and quantified trade-offs (complexity, cost, lock-in, delivery speed).
4. **Compare Competing Architectures**: When multiple viable approaches exist, run a structured comparison using [rules/architecture-debate.md](rules/architecture-debate.md) against identical criteria and explicit non-goals.
5. **Freeze & Handoff**: Stop questioning as soon as blocking forks are resolved; emit accepted decisions, stated defaults, and explicit non-goals to `project-planner`, `system-design`, or `api-architect`.

## LLM Red Flags

- Dumping 8–12 open-ended questions instead of pruning to 1–3 decision-changing forks.
- Blocking a straightforward, reversible task with Socratic ceremony or asking questions already answered in `package.json` or existing code.
- Offering false choices (one good option plus two obvious strawmen) instead of genuinely viable trade-offs.
- Skipping explicit **Non-Goals**, allowing scope creep to silently expand infrastructure.
- Treating optional aesthetic or naming preferences as blocking architecture gates.

## Resources

- [rules/dynamic-questioning.md](rules/dynamic-questioning.md) — Minimum Viable Questions (MVQ) formulation and domain fork patterns.
- [rules/architecture-debate.md](rules/architecture-debate.md) — Structured multi-option debate matrix (YAGNI/KISS/DRY) and consensus template.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Discovery preconditions, rollback, and handoff exit gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
