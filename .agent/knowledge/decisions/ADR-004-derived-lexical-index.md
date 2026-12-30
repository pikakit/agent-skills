---
id: ADR-004
schema_version: 1.0.0
kind: decision
title: Prefer a derived lexical index before SQLite FTS5
status: accepted
implementation_status: implemented
scope:
  workspace: agent-skill-kit
  components: [knowledge, retrieval]
claim: Retrieval uses a deterministic derived lexical index compiled from Markdown; SQLite FTS5 remains deferred until a benchmark justifies a native driver decision.
evidence:
  - type: repo_file
    ref: .agent/skills/knowledge-compiler/scripts/retrieval/bm25.ts
    result: supports
    verified_at: 2026-12-30T00:00:00Z
    note: Implements deterministic NFKC tokenization, lexical index construction, and BM25 scoring.
  - type: repo_file
    ref: .agent/skills/knowledge-compiler/scripts/retrieval/indexer.ts
    result: supports
    verified_at: 2026-12-30T00:00:00Z
    note: Compiles derived catalog, graph, and lexical-index JSON artifacts deterministically from Markdown.
  - type: repo_file
    ref: .agent/skills/knowledge-compiler/scripts/knowledge.ts
    result: supports
    verified_at: 2026-12-30T00:00:00Z
    note: Exposes compile, query, and context-pack CLI commands backed by the derived lexical index.
  - type: repo_file
    ref: package.json
    result: supports
    verified_at: 2026-12-30T00:00:00Z
    note: Declares knowledge and knowledge:retrieve scripts with zero SQLite runtime dependency.
provenance:
  type: accepted_decision
  refs:
    - .agent/skills/knowledge-compiler/scripts/retrieval/bm25.ts
    - .agent/skills/knowledge-compiler/scripts/retrieval/indexer.ts
    - .agent/skills/knowledge-compiler/scripts/knowledge.ts
    - package.json
confidence: high
valid_when:
  - field: component
    operator: equals
    value: retrieval
last_verified: 2026-12-30
review_interval_days: 180
supersedes: []
---

# ADR-004: Prefer a Derived Lexical Index Before SQLite FTS5

## Context

The knowledge corpus needs deterministic, ranked retrieval as it grows without introducing an unnecessary native SQLite driver or opaque binary cache. Earlier historical notes claimed that SQLite FTS5, `memory.sqlite`, and local embedding infrastructure were already deployed, though no SQLite dependency exists in `package.json`.

FTS5 with BM25 remains a future scaling option if corpus size or latency exceeds agreed limits, but pure TypeScript BM25 over compiled JSON keeps retrieval portable, offline-safe, and inspectable across Windows, Linux, and macOS.

## Decision

Knowledge retrieval is implemented on top of a deterministic derived lexical index (`generated/lexical-index.json`) compiled from authoritative Markdown without executing arbitrary knowledge content:

- `.agent/skills/knowledge-compiler/scripts/retrieval/bm25.ts` performs deterministic tokenization, lexical index construction, and BM25 scoring.
- `.agent/skills/knowledge-compiler/scripts/retrieval/indexer.ts` compiles derived `catalog.json`, `graph.json`, and `lexical-index.json` artifacts from Markdown.
- `.agent/skills/knowledge-compiler/scripts/knowledge.ts` and `package.json` (`npm run knowledge`, `npm run knowledge:retrieve`) expose `compile`, `query`, and byte-budgeted `context` operations.

SQLite FTS5 remains deferred until a benchmark proves the derived JSON lexical index misses an agreed retrieval quality, latency, or corpus-size threshold. Any future FTS5 ADR must specify Node >=20.6.0 driver support, migration, rollback, and Windows behavior.

## Consequences

- Zero SQLite driver or embedding runtime dependency is required.
- Compiled retrieval artifacts are deterministic, inspectable, and safely rebuildable from Markdown ([ADR-002](ADR-002-markdown-source-of-truth.md)).
- `compile --check` and `knowledge-linter` detect drift between authoritative Markdown and `generated/lexical-index.json`.
- SQLite FTS5 and vector embeddings remain deferred options rather than active dependencies.
