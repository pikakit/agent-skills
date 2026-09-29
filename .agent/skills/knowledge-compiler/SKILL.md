---
name: knowledge-compiler
description: Capture evidence-backed project lessons, promote durable knowledge, or compile deterministic knowledge indexes.
metadata:
  id: knowledge-compiler
  schema_version: "2.0.0"
  type: hybrid
  category: knowledge
  risk_tier: high
  version: "3.9.224"
  author: pikakit
  triggers: ["capture verified lesson", "promote project knowledge", "compile knowledge index", "record accepted ADR"]
  negative_triggers: ["lint knowledge", "create a skill", "record hypothesis"]
  coordinates_with: [knowledge-linter, skill-generator, problem-checker]
  capabilities: ["evidence capture", "gated promotion", "deterministic compilation", "contextual retrieval", "secret prefilter"]
  entrypoints:
    knowledge: {script: .agent/skills/knowledge-compiler/scripts/knowledge.ts, network: false}
    secret-scan: {script: .agent/skills/knowledge-compiler/scripts/secret-scanner.ts, network: false}
  platforms: [cross-platform]
  last_reviewed: "2026-09-28"
  review_interval_days: 180
---

# Knowledge Compiler

Convert verified project evidence into concise, traceable knowledge. Preserve provenance, distinguish observation from inference, and never store credentials or personal data without a documented requirement.

## Commands

Use the repository scripts; they resolve the installed local `tsx` binary without downloading tools:

```bash
npm run knowledge -- capture --input event.json [--apply] [--format json]
npm run knowledge -- promote SIG-001 --kind gotcha [--apply] [--format json]
npm run knowledge -- compile [--apply | --check] [--format json]
npm run knowledge -- status [--format json]
npm run knowledge -- query --input ide-context.json [--query text] [--top-k 8] [--format json]
npm run knowledge -- context --input ide-context.json [--budget 4096] [--format json]
```

`capture`, `promote`, and `compile` are dry-run operations unless `--apply` is explicit. Capture requires structured evidence and writes an immutable evidence record plus an atomic signal. Promotion requires the status and provenance appropriate to the target kind. Compile derives catalog, graph, and lexical artifacts deterministically; `--check` fails on drift.

`query` and `context` are read-only. Their input must satisfy `.agent/standards/ide-context.schema.json`; default retrieval excludes proposed, stale, future-dated, superseded, and inapplicable artifacts. Context output respects the caller's UTF-8 byte budget. An IDE supplies context but never grants this skill permission to capture or mutate knowledge.

## Failure Contract

Abort the write when secret scanning, parsing, evidence validation, or index update fails. Writes are root-contained, atomic, and rolled back byte-for-byte on post-write failure. Do not mark failed or partial compilation as complete.

Read `rules/secret-prefilter.md` before writes. Run `npm run secret:scan -- <path>` through the repository command contract; do not duplicate the scanner's detection logic.
