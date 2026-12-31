# PikaKit Skill Design Guide

> PikaKit v4.0.2. The machine-readable authority is `.agent/standards/skill.schema.json`; production requirements live in `.agent/standards/PRODUCTION_RUBRIC.md`.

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

Use canonical nested IDs such as `debug-pro/root-cause-tracing`. Keep existing public names for compatibility. Optional `agentskills.io` top-level interoperability fields (`license`, `compatibility`, `allowed-tools`) are permitted alongside `name`, `description`, and `metadata` when declared in `.agent/standards/skill.schema.json`. Machine-readable discovery of all 55 public (58 total) skills, 20 workflows, and 17 executable entrypoints is published in [`.agent/catalog.json`](../.agent/catalog.json) (regenerated with `npm run catalog:generate` and checked with `npm run validate:catalog`).

## Skill Types

| Type | Meaning |
|---|---|
| `knowledge` | Instructions and references only; never execute it as a command |
| `executable` | One or more declared, tested TypeScript entrypoints |
| `hybrid` | Knowledge plus explicitly declared executable entrypoints |

Every entrypoint under `metadata.entrypoints.<name>` declares:

- `script` (required): repository-relative `.agent/.../*.ts` TypeScript path.
- `network` (required): `boolean` declaring whether the script requires network access.
- `read_only` (explicitly declared across all 17 entrypoints): `boolean` marking static/auditor commands safe for read-only verification and lazy `load_mode: on_failure` execution (`true` for read-only auditors/search/validators, `false` for mutating tools such as `knowledge` and `auto-preview`).
- `args_template` (explicitly declared across all 17 entrypoints): `string[]` CLI argument template for `recommended_commands[].argv` (supports `{project}`, `{root}`, `{kit}`, and `{format}` placeholders).

Workflows invoke only the entrypoint(s) and `recommended_commands` returned by the resolver.

### Consumer Static Verifiers (10 Checkers)

Ten read-only static verifiers ship as hybrid/executable skill entrypoints and run in both `/validate` (`load_mode: on_failure`) and `npm run checklist -- <project> --mode consumer`:

| Skill | Entrypoint | Script | npm Script |
|---|---|---|---|
| `knowledge-compiler` | `secret-scan` | `.agent/skills/knowledge-compiler/scripts/secret-scanner.ts` | `npm run validate:secrets` / `npm run secret:scan` |
| `security-scanner` | `security-audit` | `.agent/skills/security-scanner/scripts/security_audit.ts` | `npm run audit:security` |
| `cloudflare-deploy`, `cloudflare-workers` | `wrangler-audit` | `.agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts` | `npm run audit:wrangler` |
| `nextjs-pro` | `nextjs-audit` | `.agent/skills/nextjs-pro/scripts/nextjs_audit.ts` | `npm run audit:nextjs` |
| `typescript-expert` | `ts-hygiene` | `.agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts` | `npm run audit:ts-hygiene` |
| `api-architect` | `api-audit` | `.agent/skills/api-architect/scripts/api_contract_audit.ts` | `npm run audit:api` |
| `data-modeler` | `schema-validate` | `.agent/skills/data-modeler/scripts/schema_validator.ts` | `npm run audit:schema` |
| `design-system` | `ux-audit` | `.agent/skills/design-system/scripts/ux_audit.ts` | `npm run audit:ux` |
| `seo-optimizer` | `seo-check` | `.agent/skills/seo-optimizer/scripts/seo_checker.ts` | `npm run audit:seo` |
| `mobile-design` | `mobile-audit` | `.agent/skills/mobile-design/scripts/mobile_audit.ts` | `npm run audit:mobile` |

## Progressive Disclosure

1. Use frontmatter for discovery, ownership, risk, capability, and routing metadata (indexed into [`.agent/catalog.json`](../.agent/catalog.json)).
2. Keep `SKILL.md` below 6 KiB with the essential procedure and boundaries.
3. Put one concern per sourced file under `rules/`, below 8 KiB.
4. Put supporting detail under `references/`, below 16 KiB per chunk.
5. Generate compact `AGENTS.md` manifests linking directly to individual `rules/*.md` files; do not edit generated artifacts directly (pass `--emit-full` to `compile:agents` only when an offline concatenated `references/AGENTS.full.md` bundle is explicitly needed).

Read `load_mode: full` `SKILL.md` descriptors completely before the skill's first selected workflow phase, loading referenced rules only when relevant. For `load_mode: on_failure` lazy auditors, execute the resolved `recommended_commands` directly and read `SKILL.md` only when the check fails or warns. Never apply an unread `full` skill from memory or keyword similarity alone.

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
npm run validate:catalog
npm run validate
```

Acceptance requires valid schema, approved sources, current review dates, bounded files, deterministic generated artifacts, working relative links, passing routing evaluation, strict TypeScript, and tests for every executable entrypoint.
