---
name: knowledge-compiler
description: Capture verified lessons, promote knowledge, compile indexes.
metadata:
  id: knowledge-compiler
  schema_version: 2.0.0
  type: hybrid
  category: knowledge
  risk_tier: high
  version: 3.9.224
  author: pikakit
  triggers: [capture verified lesson,promote project knowledge,compile knowledge index]
  negative_triggers: [lint knowledge,create a skill]
  coordinates_with: [knowledge-linter,skill-generator,problem-checker]
  capabilities: [evidence capture,gated promotion,deterministic compilation,contextual retrieval,secret prefilter]
  entrypoints:
    knowledge: {script: .agent/skills/knowledge-compiler/scripts/knowledge.ts,network: false,read_only: false,args_template: [status,--root,"{project}",--format,json]}
    secret-scan: {script: .agent/skills/knowledge-compiler/scripts/secret-scanner.ts,network: false,read_only: true,args_template: [--all,--root,"{project}",--format,json]}
  platforms: [cross-platform]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# Knowledge Compiler

Convert verified project evidence into concise, traceable knowledge. Preserve provenance, distinguish observation from inference, and never store credentials or personal data without a documented requirement.

## Commands

Repository scripts (`--root` defaults to `<cwd>` when `.agent` exists, else kit root):

```bash
npm run knowledge -- capture --input - [--apply] [--root <projectRoot>] [--format json]
npm run knowledge -- promote SIG-001 --kind gotcha [--provenance accepted_decision] [--apply] [--root <projectRoot>] [--format json]
npm run knowledge -- verify <ID> [--apply] [--root <projectRoot>] [--format json]
npm run knowledge -- supersede <OLD-ID> --by <NEW-ID> [--apply] [--root <projectRoot>] [--format json]
npm run knowledge -- compile [--apply | --check] [--root <projectRoot>] [--format json]
npm run knowledge -- status [--root <projectRoot>] [--format json]
npm run knowledge -- query --input - [--query text] [--top-k 8] [--root <projectRoot>] [--format json]
npm run knowledge -- context --input - [--budget 4096] [--root <projectRoot>] [--format json]
npm run secret:scan -- <path|--all|--root <projectRoot>> --format json
```

Consumer-repo / PowerShell-safe invocation (use `node --import tsx` directly; pipe UTF-8 JSON via stdin `--input -`):

```bash
node --import tsx <kit>/.agent/skills/knowledge-compiler/scripts/knowledge.ts <capture|compile|verify|supersede> [--input -] [--apply|--check] --root <projectRoot> --format json
node --import tsx <kit>/.agent/skills/knowledge-compiler/scripts/secret-scanner.ts --all --root <projectRoot> --format json
```

- `capture`, `promote`, `verify`, `supersede`, and `compile` are dry-run unless `--apply` is passed. Prefer `--input -` over stdin so no temp files are left behind.
- `promote` supports `--provenance <type>` (e.g., `accepted_decision` after user approval for `--kind decision`); `verify` refreshes `last_verified` and `evidence[].verified_at`; `supersede` atomically marks `<OLD-ID>` superseded and links `superseded_by`/`supersedes`.
- `compile` deterministically emits `generated/{catalog,graph,lexical-index}.json` and syncs `_index.md`/`_graph.md`; `compile --check` fails closed on drift.
- `query` and `context` are read-only, exclude proposed, future-dated, superseded, inapplicable, and stale volatile claims by default, retain stale `accepted + implemented` decisions and `verified` invariants tagged `stale: true` (`stale_durable_retained`), and respect UTF-8 byte budgets. IDE context never authorizes mutation.
- `secret-scan --all` scans `process.cwd()` (or `--root <projectRoot>`) and accepts `--format json` or `--json`.

## Minimal JSON Contracts

`CaptureInput` (`capture --input -`):

```json
{
  "title": "Concise lesson title",
  "claim": "Scoped reusable claim (20-1000 chars).",
  "observation": "Concrete verified observation (20+ chars).",
  "status": "verified",
  "confidence": "high",
  "observed_at": "2026-12-30T00:00:00Z",
  "scope": { "workspace": "my-repo", "components": ["auth"] },
  "source": { "type": "repo_file", "ref": "src/auth.ts" },
  "evidence": [{ "type": "repo_file", "ref": "src/auth.ts", "result": "supports" }],
  "provenance": { "type": "repository_verification", "refs": ["src/auth.ts"] }
}
```

- `source.type === "command_result"` requires integer `source.exit_code`; `observation`/`user_decision` evidence requires `note` (5–500 chars); `command_result` evidence requires `digest` (`sha256:<64-hex>`) and `verified_at`.

`ide-context` (`query`/`context --input -`, `.agent/standards/ide-context.schema.json`):

```json
{
  "schema_version": "1.0.0",
  "workspace": "my-repo",
  "task": "Fix auth redirect loop",
  "platform": "windows",
  "ide": "antigravity",
  "budget_bytes": 4096
}
```

## Approval Gate & Post-Write Verification

- **Hard Stop:** Require explicit user confirmation before `promote --kind decision --apply` or `promote --kind invariant --apply` (`decision` requires `provenance.type: "accepted_decision"`).
- **Mandatory Post-Write Lint:** After every `--apply`, run `compile --apply` and `knowledge-linter` (`npm run validate:knowledge` or `node --import tsx <kit>/.agent/skills/knowledge-linter/scripts/audit_knowledge.ts --root <projectRoot> --format json`) and require exit `0`.

## Failure Contract

Abort writes on secret-scan, parse, schema/evidence, or compile failure. Writes are root-contained, atomic, and rolled back byte-for-byte on post-write failure. Read `rules/secret-prefilter.md` before writes; never duplicate scanner detection logic.
