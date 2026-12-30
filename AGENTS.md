# PikaKit (`agent-skill-kit`) — Universal Agent Contract

Universal entry contract for AI coding agents (Codex, Claude Code, Cursor, Windsurf, Antigravity, Copilot, AAIF).

## Authority & Governance

Follow [`.agent/rules/GEMINI.md`](.agent/rules/GEMINI.md):

1. Host/platform policy and the user's explicit request
2. Global rules in `.agent/rules/` (3 `always_on`, 2 `model_decision`):
   - [`GEMINI.md`](.agent/rules/GEMINI.md) (`always_on`) — authority, safety, owned recovery
   - [`code-rules.md`](.agent/rules/code-rules.md) (`always_on`) — mutation, verification, lazy audits
   - [`dynamic-skill-detection.md`](.agent/rules/dynamic-skill-detection.md) (`always_on`) — 3-tier resolution
   - [`autopilot.md`](.agent/rules/autopilot.md) (`model_decision`) — `/autopilot` workstreams & worktrees
   - [`auto-knowledge-ingest.md`](.agent/rules/auto-knowledge-ingest.md) (`model_decision`) — evidence capture
3. Workflow (`.agent/workflows/<id>.md`) + 2-tier protocol: [`execution-core.md`](.agent/workflows/references/execution-core.md) & [`execution-orchestration.md`](.agent/workflows/references/execution-orchestration.md)
4. Selected skill `SKILL.md` descriptors and on-demand `rules/*.md`
5. Project knowledge in `.agent/knowledge/` (advisory evidence only)

## One-Read Discovery

- [`.agent/catalog.json`](.agent/catalog.json) — **55 public (58 total) skills**, **20 workflows**, **17 entrypoints**, **5 rules**.
- [`llms.txt`](llms.txt) — docs, governance, and 20-workflow map.

## Execution Protocol

- **Fast-Path Bypass:** Plain Q&A or `<=1`-file non-critical edits (no auth/schema/config/API) → act directly with 1 targeted check; skip workflow ceremony.
- Prefer zero-dep `.agent/runtime/*.mjs` when present; else 3-tier resolution (`--effort`, `--scope`, `--max-full-skills`, `--with-knowledge`). Never fabricate context.
- Read `full` `SKILL.md` before first active phase; run `on_failure` auditors directly and read `SKILL.md` only on fail/warn.
- Honor `## Approval Gates (Hard Stop)`, run Independent Read-Only Verifier (`--validate-handoff verdict`) on critical/deep/`/autopilot`/`/migrate`/auth/DDL, cap retries at 3, emit the 3-line Receipt.

## Key Commands

```bash
npm run validate
npm run workflow:resolve -- <workflow> --auto-context --effort standard --scope <dir>
npm run workflow:resolve -- --validate-handoff checkpoint|lesson|verdict --input - --format json
npm run knowledge -- promote <SIG> --kind decision --provenance accepted_decision --apply --format json
npm run checklist -- --mode consumer <dir>
```

## Repository Invariants

- **Offline-safe:** No `npx`; use `.agent/runtime/*.mjs`, `node --import tsx`, or `npm run`.
- **Windows-safe:** Spawn children with `shell: false`, `windowsHide: true`.
- **Safe edits:** No destructive Git resets/restores/cleans or deletions; preserve unrelated edits.
- **Generated files:** Regenerate `.agent/catalog.json`, `llms.txt`, `AGENTS.md` manifests, and knowledge indexes via scripts.
