---
id: CON-004
schema_version: 1.0.0
kind: concept
title: IDE knowledge plane lifecycle
status: verified
scope:
  workspace: agent-skill-kit
  components: [knowledge, ide-integration]
claim: IDE events become durable knowledge only through evidence capture, scoped candidate review, promotion gates, deterministic compilation, and budgeted retrieval.
evidence:
  - type: repo_file
    ref: .agent/knowledge/_index.md
    result: supports
    verified_at: 2026-09-29T00:00:00Z
  - type: repo_file
    ref: .agent/rules/auto-knowledge-ingest.md
    result: supports
    verified_at: 2026-09-29T00:00:00Z
provenance:
  type: repository_verification
  refs: [.agent/knowledge/_index.md, .agent/rules/auto-knowledge-ingest.md]
confidence: high
valid_when:
  - field: component
    operator: equals
    value: knowledge
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# IDE Knowledge Plane Lifecycle

## Summary

The knowledge plane externalizes durable memory without pretending that a model retrains itself after a session. IDE context is transient; evidence is immutable and redacted; candidate signals are reviewable; durable Markdown is authoritative; catalogs and retrieval indexes are derived.

## Lifecycle

1. Capture a minimal observation with provenance and scope.
2. Redact secrets and retain an integrity digest for stored evidence.
3. Propose a signal without granting it durable status.
4. Verify applicability, contradiction, freshness, and authority.
5. Promote only reusable knowledge with explicit evidence.
6. Compile deterministic catalog, graph, and lexical artifacts.
7. Retrieve a small context pack based on task, file, symbol, diagnostics, platform, and IDE.

Session transcripts, Git commits, signal counts, or model confidence alone never trigger promotion. Generated artifacts can be rebuilt and are not the source of truth.

## Related Decisions

- [ADR-002: Markdown source of truth](../decisions/ADR-002-markdown-source-of-truth.md)
- [ADR-003: Evidence-gated promotion](../decisions/ADR-003-evidence-gated-promotion.md)
- [ADR-004: Derived lexical index](../decisions/ADR-004-derived-lexical-index.md)
