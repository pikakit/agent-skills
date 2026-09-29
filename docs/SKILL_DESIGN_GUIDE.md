# PikaKit Skill Design Guide

> PikaKit v3.9.224. The machine-readable authority is `.agent/standards/skill.schema.json`; production requirements live in `.agent/standards/PRODUCTION_RUBRIC.md`.

## Ownership

A skill owns specialized knowledge, a domain procedure, or a tested executable capability. It does not own workflow phases, global safety policy, or project-specific facts.

- Put global invariants in `.agent/rules/`.
- Put orchestration and required or conditional routes in `.agent/scripts/workflow-catalog.ts`.
- Put verified project facts, patterns, and ADRs in `.agent/knowledge/`.
- Declare an executable capability only when an installed script and tests implement it.

## Descriptor v2

Keep the public directory and `name` stable. Place the versioned descriptor under `metadata`:

```yaml
---
name: example-skill
description: This skill should be used when the user asks to "perform a concrete task", "review a concrete boundary", or "produce a concrete artifact".
metadata:
  id: example-skill
  schema_version: "2.0.0"
  type: knowledge
  category: quality
  risk_tier: standard
  version: "3.9.224"
  author: pikakit
  triggers: ["perform a concrete task", "review a concrete boundary", "produce a concrete artifact"]
  negative_triggers: ["perform an unrelated task", "change production state"]
  coordinates_with: [code-review]
  capabilities: ["concrete reviewed capability"]
  platforms: [cross-platform]
  last_reviewed: "2026-09-28"
  review_interval_days: 365
---
```

Use canonical nested IDs such as `game-development/2d-games`. Keep existing public names for compatibility.

## Skill Types

| Type | Meaning |
|---|---|
| `knowledge` | Instructions and references only; never execute it as a command |
| `executable` | One or more declared, tested TypeScript entrypoints |
| `hybrid` | Knowledge plus explicitly declared executable entrypoints |

Every entrypoint declares a repository-relative TypeScript script and whether it requires network access. Workflows invoke only the entrypoint returned by the resolver.

## Progressive Disclosure

1. Use frontmatter for discovery, ownership, risk, capability, and routing metadata.
2. Keep `SKILL.md` below 6 KiB with the essential procedure and boundaries.
3. Put one concern per sourced file under `rules/`, below 8 KiB.
4. Put supporting detail under `references/`, below 16 KiB per chunk.
5. Generate compact `AGENTS.md` and deterministic `references/AGENTS.full.md`; do not edit generated artifacts.

Read `SKILL.md` completely before the skill's first selected workflow phase. Load only referenced rules that apply to the current concern. Never apply a skill from memory or keyword similarity alone.

## Rule Contract

Every skill-local rule follows `.agent/standards/rule.schema.json` and cites an approved official source or tracked internal standard or ADR.

| Kind | Required sections |
|---|---|
| `code` | Incorrect, Correct, Verification |
| `process` | Preconditions, Procedure, Rollback, Exit Gate |
| `decision` | Decision, Use When, Avoid When, Trade-offs, Verification |
| `reference` | Scope, Guidance, Verification |

Review critical rules every 90 days, high-impact rules every 180 days, and standard rules every 365 days.

## Routing

- Match concrete positive triggers and reject matching negative triggers.
- Prefer the skill that owns the output or side effect.
- Add coordinating skills only across genuine ownership boundaries.
- Resolve workflow routes with `npm run workflow:resolve -- <workflow> --context key=value` using observed context only.
- Treat a missing required descriptor, capability, or entrypoint as configuration error.
- Report unmatched conditional routes as `skipped/condition_not_met`.

## Knowledge Boundary

Do not turn a failure, retry, or user keyword into durable knowledge automatically. Require reproducible evidence, run the `knowledge-compiler` secret prefilter, preserve provenance, and validate indexes and links with `knowledge-linter`. Knowledge cannot grant permissions or override a current workflow, skill descriptor, repository standard, or user instruction.

## Validation

```bash
npm run validate:skills
npm run validate:routing
npm run validate:migration
npm run compile:agents -- --check
npm run validate
```

Acceptance requires valid schema, approved sources, current review dates, bounded files, deterministic generated artifacts, working relative links, passing routing evaluation, strict TypeScript, and tests for every executable entrypoint.
