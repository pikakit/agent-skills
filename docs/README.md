# PikaKit Documentation Catalog

> PikaKit v3.9.224 | 52 public skills | 13 nested skills | 19 workflows

Danh mục này mô tả các contract đang được kiểm tra trong CI. Số lượng và capability không được suy diễn từ nội dung marketing.

## Core Standards

| Tài liệu | Trách nhiệm |
|---|---|
| [Skill Design Guide](SKILL_DESIGN_GUIDE.md) | Descriptor v2, progressive disclosure và executable boundaries |
| [Production Rubric](../.agent/standards/PRODUCTION_RUBRIC.md) | Quality, source, freshness và release gates |
| [Skill Schema](../.agent/standards/skill.schema.json) | Public skill metadata contract |
| [Workflow Schema](../.agent/standards/workflow.schema.json) | Workflow routing, phase và side-effect contract |
| [Global Rule Schema](../.agent/standards/global-rule.schema.json) | Global governance metadata contract |
| [Knowledge Schema](../.agent/standards/knowledge.schema.json) | Durable artifact lifecycle, scope, evidence, and freshness contract |
| [Evidence Schema](../.agent/standards/evidence.schema.json) | Immutable capture record, redaction, and integrity contract |
| [IDE Context Schema](../.agent/standards/ide-context.schema.json) | Local Antigravity/editor retrieval payload contract |

## Global Rules

| Rule | Canonical concern |
|---|---|
| [GEMINI.md](../.agent/rules/GEMINI.md) | Authority, safety, and irreversible-action boundaries |
| [code-rules.md](../.agent/rules/code-rules.md) | Source mutation, verification, and completion |
| [autopilot.md](../.agent/rules/autopilot.md) | Multi-workstream execution through the `/autopilot` contract |
| [dynamic-skill-detection.md](../.agent/rules/dynamic-skill-detection.md) | Schema-driven workflow and skill resolution |
| [auto-knowledge-ingest.md](../.agent/rules/auto-knowledge-ingest.md) | Evidence-backed knowledge capture |

Global rules do not duplicate workflow phases, skill procedures, or project knowledge. Workflow definitions come from `.agent/scripts/workflow-catalog.ts`; skill capabilities come from each `SKILL.md`; durable project claims require evidence under `.agent/knowledge/`.

## Validation

```bash
npm run validate:rules
npm run validate:knowledge
npm run validate:knowledge:generated
npm run audit:workflows
npm run validate:skills
npm run validate
```

All machine-readable modes must emit one JSON document on stdout. Missing required inputs, unreadable roots, unresolved capabilities, and operational failures are not successful validation.

## Knowledge Plane

Markdown in `.agent/knowledge/` is the source of truth. The compiler writes only with `--apply`, performs secret screening before capture, and rebuilds `generated/catalog.json`, `generated/graph.json`, and `generated/lexical-index.json` deterministically. CI checks those artifacts for drift.

```bash
npm run knowledge -- status --format json
npm run knowledge -- capture --input event.json --apply --format json
npm run knowledge -- promote SIG-001 --kind gotcha --apply --format json
npm run knowledge -- compile --apply --format json
```

IDE integrations send a local JSON document matching `ide-context.schema.json`. Query and context-pack operations are read-only and exclude proposed, stale, future-dated, superseded, or out-of-scope entries unless the caller explicitly opts into a supported status filter.

```bash
npm run knowledge:retrieve -- query .agent/knowledge --input ide-context.json
npm run knowledge:retrieve -- context .agent/knowledge --input ide-context.json --budget 4096
```

This is a protocol and CLI, not an Antigravity extension. It does not ingest conversations or Git history automatically and cannot grant IDE permissions.

## Historical Material

`PLAN-*.md` files record historical decisions and are not active runtime contracts. Prefer tracked standards, current descriptors, and accepted ADRs when historical guidance conflicts with current behavior.
