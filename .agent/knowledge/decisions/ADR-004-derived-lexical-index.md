---
id: ADR-004
schema_version: 1.0.0
kind: decision
title: Prefer a derived lexical index before SQLite FTS5
status: proposed
implementation_status: planned
scope:
  workspace: agent-skill-kit
  components: [knowledge, retrieval]
claim: Retrieval should begin with a deterministic derived lexical index; SQLite FTS5 requires a later benchmark and implementation decision.
evidence:
  - type: repo_file
    ref: package.json
    result: supports
    verified_at: 2026-09-29T00:00:00Z
    note: The repository has no SQLite runtime dependency or search command.
  - type: repo_file
    ref: .agent/knowledge/decisions/ADR-002-markdown-source-of-truth.md
    result: supports
    verified_at: 2026-09-29T00:00:00Z
provenance:
  type: historical_migration
  refs: [package.json, .agent/knowledge/decisions/ADR-002-markdown-source-of-truth.md]
confidence: high
valid_when:
  - field: component
    operator: equals
    value: retrieval
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# ADR-004: Prefer a Derived Lexical Index Before SQLite FTS5

## Context

The corpus needs ranked retrieval as it grows. The former record stated that SQLite FTS5, `memory.sqlite`, `pikakit search`, `pikakit doctor`, incremental watermarks, and embedding infrastructure were partially implemented. The repository contains no evidence for those capabilities.

FTS5 with BM25 remains a possible scaling option. Its benefits include prefix matching, weighted fields, and efficient retrieval for a large local corpus, but those benefits do not justify an unneeded native dependency at the current scale.

## Decision

This proposal starts with a deterministic lexical index compiled from Markdown. The index is derived, versioned only when required by repository policy, and rebuilt without executing arbitrary knowledge content.

SQLite FTS5 is deferred until a benchmark shows that the lexical index misses an agreed retrieval target or exceeds an agreed latency or corpus-size threshold. Any later FTS5 decision must specify driver support for Node 18, migration, rollback, and Windows behavior.

## Consequences

- No SQLite driver or embedding dependency is introduced now.
- Retrieval behavior remains inspectable and reproducible.
- Prefix rewriting, weighted title/tag/body fields, incremental hashes, and FTS5 tables remain candidate techniques rather than current features.
- The accepted Markdown source-of-truth boundary remains unchanged.
