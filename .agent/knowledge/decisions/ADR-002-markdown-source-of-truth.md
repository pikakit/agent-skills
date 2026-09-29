---
id: ADR-002
schema_version: 1.0.0
kind: decision
title: Keep durable knowledge in reviewable Markdown
status: accepted
implementation_status: implemented
scope:
  workspace: agent-skill-kit
  components: [knowledge]
claim: Version-controlled Markdown is the source of truth for durable knowledge, while every search index or cache is derived and disposable.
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
  type: accepted_decision
  refs: [.agent/knowledge/_index.md, .agent/rules/auto-knowledge-ingest.md]
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: agent-skill-kit
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# ADR-002: Keep Durable Knowledge in Reviewable Markdown

## Context

Human review, version control, and deterministic compilation require an authoritative format that is inspectable without a proprietary runtime. Earlier text asserted that a `memory.sqlite` database and a local embedding engine already existed. Neither implementation is present in this repository.

## Decision

Durable knowledge remains in Markdown with schema-validated YAML frontmatter. Generated catalogs, graphs, lexical indexes, SQLite databases, or vector stores are derivative products and must be safely rebuildable from the Markdown corpus.

No runtime cache may silently promote observations into durable knowledge. Promotion requires an explicit evidence gate and an authorized write.

## Consequences

- The repository remains readable and auditable in an IDE.
- Generated indexes can be deleted and rebuilt without losing knowledge.
- Search technology can change without migrating the authoritative corpus.
- A future binary cache needs its own implementation evidence and must not be described as deployed before it exists.

## Historical Context

The prior decision separated a proposed `memory.sqlite` vector cache from the wiki and named `@xenova/transformers` and a VS Code extension as consumers. Those implementation claims are retained here as historical context only; they are not current capabilities.
