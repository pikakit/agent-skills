# PikaKit Documentation Catalog

> PikaKit v4.0.2 | 55 public (58 total) skills | 20 workflows | 17 executable entrypoints | 5 rules

This catalog describes the contracts enforced in CI. Counts and capabilities are derived strictly from tracked descriptors and schemas, never inferred from marketing prose.

## Cross-IDE Discovery & Core Standards

| Document | Responsibility |
|---|---|
| [AGENTS.md](../AGENTS.md) | Universal cross-IDE entry contract (compact <= 3 KiB, Fast-Path Bypass, `.agent/runtime/*.mjs`) |
| [Execution Core](../.agent/workflows/references/execution-core.md) | Tier 1 lightweight workflow invariants (`<= 3.5 KiB`) & Evidence-Bound Execution Receipt |
| [Execution Orchestration](../.agent/workflows/references/execution-orchestration.md) | Tier 2 multi-workstream/high-risk protocol (`<= 5.5 KiB`): worktrees, verifier, ledgers |
| [Execution Protocol](../.agent/workflows/references/execution-protocol.md) | Slim canonical 8-section reference bridging Tier 1 and Tier 2 |
| [llms.txt](../llms.txt) | Concise machine-friendly docs, governance, and 20-workflow map |
| [Machine Catalog](../.agent/catalog.json) | Single-read deterministic index of all skills, workflows, entrypoints, and rules |
| [Skill Design Guide](SKILL_DESIGN_GUIDE.md) | Descriptor v2, `read_only`/`args_template`, frontier verifiers, and progressive disclosure |
| [Workflow Design Guide](WORKFLOW_DESIGN_GUIDE.md) | Frontier v6.0 workflows, 2-tier protocol, `--effort`, `--max-full-skills`, `--with-knowledge`, lazy audits, and approval gates |
| [Production Rubric](../.agent/standards/PRODUCTION_RUBRIC.md) | Quality, source, freshness, and release gates |
| [Skill Schema](../.agent/standards/skill.schema.json) | Public skill metadata contract |
| [Workflow Schema](../.agent/standards/workflow.schema.json) | Workflow routing, effort, `load_mode`, phase, and side-effect contract |
| [Checkpoint Ledger Schema](../.agent/standards/checkpoint-ledger.schema.json) | Compaction-resilient long-horizon handoff contract |
| [Candidate Lesson Schema](../.agent/standards/candidate-lesson.schema.json) | `CaptureInput`-compatible non-mutating lesson handoff contract |
| [Verifier Verdict Schema](../.agent/standards/verifier-verdict.schema.json) | Independent Read-Only Verifier JSON verdict contract (`--validate-handoff verdict`) |
| [Global Rule Schema](../.agent/standards/global-rule.schema.json) | Global governance metadata contract |
| [Knowledge Schema](../.agent/standards/knowledge.schema.json) | Durable artifact lifecycle, scope, evidence, and freshness contract |
| [Evidence Schema](../.agent/standards/evidence.schema.json) | Immutable capture record, redaction, and integrity contract |
| [IDE Context Schema](../.agent/standards/ide-context.schema.json) | Local Antigravity/editor retrieval payload contract |

## Global Rules

| Rule | Trigger | Canonical concern |
|---|---|---|
| [GEMINI.md](../.agent/rules/GEMINI.md) | `always_on` | Authority, safety, and irreversible-action boundaries |
| [code-rules.md](../.agent/rules/code-rules.md) | `always_on` | Source mutation, verification, lazy audits, and completion |
| [dynamic-skill-detection.md](../.agent/rules/dynamic-skill-detection.md) | `always_on` | Schema-driven 3-tier workflow and skill resolution |
| [autopilot.md](../.agent/rules/autopilot.md) | `model_decision` | Multi-workstream execution, worktrees, and verifier separation for `/autopilot` |
| [auto-knowledge-ingest.md](../.agent/rules/auto-knowledge-ingest.md) | `model_decision` | Evidence-backed knowledge capture |

Global rules do not duplicate workflow phases, skill procedures, or project knowledge. Workflow definitions come from `.agent/scripts/workflow-catalog.ts`; skill capabilities come from each `SKILL.md`; durable project claims require evidence under `.agent/knowledge/`.

## Validation

```bash
npm run validate:rules
npm run validate:knowledge
npm run validate:knowledge:generated
npm run validate:catalog
npm run audit:workflows
npm run validate:skills
npm run eval:ab
npm run validate
```

Frontier v6.0 resolver intelligence & zero-dep runtime:
- Prebuilt `.agent/runtime/*.mjs` bundles eliminate `tsx` startup overhead; `workflow-resolver.ts` attaches `runtime_argv[]` whenever `.agent/runtime/manifest.json` is present.
- `--max-full-skills <N>` caps `load_mode: full` skills (default `3` on `effort: quick`), cleanly demoting overflow read-only conditional skills to `on_failure`.
- `--with-knowledge --task "<description>"` injects a deterministic `<= 2 KiB` knowledge context pack directly into resolver JSON output.
- `.agent/scripts/eval-ab.ts` runs the 12-task A/B defect benchmark (`--runtime tsx|mjs|both`, `--format json`, `--compare <baselineJson> <kitJson>`).

Domain static verifier scripts (also invoked via `npm run checklist -- <project> --mode consumer`):

```bash
npm run audit:wrangler
npm run audit:security
npm run audit:nextjs
npm run audit:ts-hygiene
npm run audit:api
npm run audit:schema
npm run audit:ux
npm run audit:seo
npm run audit:mobile
```

All machine-readable modes must emit one JSON document on stdout. Missing required inputs, unreadable roots, unresolved capabilities, and operational failures are not successful validation.

## Knowledge Plane

Markdown in `.agent/knowledge/` is the source of truth. The compiler writes only with `--apply`, performs secret screening before capture, and rebuilds `generated/catalog.json`, `generated/graph.json`, and `generated/lexical-index.json` deterministically. CI checks those artifacts for drift.

```bash
npm run knowledge -- status --format json
npm run workflow:resolve -- --validate-handoff checkpoint|lesson|verdict --input - --format json
npm run knowledge -- capture --input - --apply --format json
npm run knowledge -- promote SIG-001 --kind decision --provenance accepted_decision --apply --format json
npm run knowledge -- verify ADR-001 --apply --format json
npm run knowledge -- supersede ADR-001 --by ADR-002 --apply --format json
npm run knowledge -- compile --apply --format json
```

IDE integrations send a local JSON document matching `ide-context.schema.json`. Query and context-pack operations are read-only and exclude proposed, stale, future-dated, superseded, or out-of-scope entries unless the caller explicitly opts into a supported status filter.

```bash
npm run knowledge:retrieve -- query .agent/knowledge --input ide-context.json
npm run knowledge:retrieve -- context .agent/knowledge --input ide-context.json --budget 4096
```

This is a protocol and CLI, not an Antigravity extension. It does not ingest conversations or Git history automatically and cannot grant IDE permissions.
