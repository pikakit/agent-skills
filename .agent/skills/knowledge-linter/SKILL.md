---
name: knowledge-linter
description: This skill should be used when the user asks to audit project knowledge for stale claims, broken links, contradictions, or missing evidence.
metadata:
  id: knowledge-linter
  schema_version: "2.0.0"
  type: hybrid
  category: knowledge
  risk_tier: standard
  version: "3.9.224"
  author: pikakit
  triggers: ["lint the knowledge base", "find stale project knowledge", "check knowledge links", "audit knowledge evidence"]
  negative_triggers: ["compile new knowledge", "create a reusable skill", "lint source code"]
  coordinates_with: [knowledge-compiler, problem-checker]
  capabilities: ["staleness detection", "link integrity review", "contradiction reporting", "evidence coverage review"]
  entrypoints:
    lint: {script: .agent/skills/knowledge-linter/scripts/audit_knowledge.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Knowledge Linter

Audit durable project knowledge without silently rewriting it. Report evidence, severity, and a proposed remediation for each finding.

## Commands

Repository command (defaults to `<cwd>/.agent/knowledge` when present, else the kit root):

```bash
npm run validate:knowledge
npm run validate:knowledge -- --format json
```

Consumer-repo / explicit project root command (resolves `<projectRoot>/.agent/knowledge` and validates `repo_file`/`regression_test` evidence relative to `<projectRoot>`):

```bash
node --import tsx <kit>/.agent/skills/knowledge-linter/scripts/audit_knowledge.ts --root <projectRoot> --format json
```

## Procedure

1. Inventory decisions, concepts, gotchas, signals, playbooks, invariants, evidence records, and generated indexes.
2. Validate schema-v1 frontmatter, `kind`-to-ID-prefix and folder ownership, relative Markdown links, WikiLinks, and `evidence/*.yaml` canonical SHA-256 digests.
3. Flag a claim as stale from its declared review policy or superseding evidence, not from a universal age threshold. Stale `accepted + implemented` decisions and `verified` invariants emit `warning` (matching retrieval's `stale_durable_retained`); stale volatile claims emit `error`.
4. Detect orphaned index entries, duplicate identities, unresolved contradictions, invalid supersession, missing local evidence files (`../evidence/*.yaml`), and drift across `_index.md` (including the total row), `_graph.md`, and `generated/{catalog,graph,lexical-index}.json`.
5. Run `lint` for deterministic checks (add `--strict` to promote warnings to exit `1` and `--format json` for machine-readable output).
6. Route accepted repairs to `knowledge-compiler` and rerun the audit.

## Exit Gate

Pass when required metadata, links, digests, and indexes are valid with zero errors (fresh initialized consumer scaffolds with 0 active Markdown documents pass cleanly). Exit `1` for knowledge defects (or warnings under `--strict`) and `2` for a missing, unreadable, or non-scaffold empty root. Never auto-delete knowledge or treat a missing/unreadable root as healthy.
