---
id: ADR-003
schema_version: 1.0.0
kind: decision
title: Replace autonomous clustering with evidence-gated promotion
status: accepted
implementation_status: implemented
scope:
  workspace: agent-skill-kit
  components: [knowledge, knowledge-compiler]
claim: Similarity and signal volume may suggest candidates, but only scoped evidence, validation, and explicit authorization may promote durable knowledge.
evidence:
  - type: repo_file
    ref: .agent/rules/auto-knowledge-ingest.md
    result: supports
    verified_at: 2026-12-30T00:00:00Z
  - type: repo_file
    ref: .agent/knowledge/_index.md
    result: supports
    verified_at: 2026-12-30T00:00:00Z
provenance:
  type: accepted_decision
  refs: [.agent/rules/auto-knowledge-ingest.md]
confidence: high
valid_when:
  - field: component
    operator: equals
    value: knowledge
last_verified: 2026-12-30
review_interval_days: 90
supersedes: []
---

# ADR-003: Replace Autonomous Clustering with Evidence-Gated Promotion

## Context

The historical “Epistemic Clustering Membrane” attempted to prevent wiki bloat by clustering runtime signals. It specified cosine similarity, a `0.7 / 0.3` scoring formula, and proposed SQLite tables for signals, patterns, lessons, embeddings, versions, and feedback. No implementation or benchmark was retained for those details.

Similarity is useful for candidate discovery, but it cannot establish truth, determine scope, or grant authority to persist a claim.

## Decision

Candidate generation and durable promotion are separate operations. Signal counts, embeddings, lexical similarity, and model confidence may rank candidates only. Promotion requires scoped evidence, secret scanning, contradiction checks, schema validation, and explicit authorization.

Typos, transient network failures, secrets, personal data, and environment-specific noise are excluded unless a reviewer deliberately records a narrowly scoped gotcha.

## Consequences

- Repetition alone never makes a claim true.
- False or stale candidates remain reversible and cannot silently alter durable context.
- Semantic or lexical ranking can be added later without changing the promotion authority boundary.
- The historical database schema and scoring formula remain non-normative design notes, not deployed behavior.
