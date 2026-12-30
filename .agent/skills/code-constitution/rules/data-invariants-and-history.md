---
title: Authoritative State, Contract Boundaries, and Audit History
summary: Enforce server/storage authority over persistent state, validate all trust-boundary contracts, isolate optimistic UI from persisted truth, and keep audit ledgers append-only.
kind: reference
impact: critical
tags: [data-integrity, invariants, audit-history, contracts]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP Input Validation Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
  - title: OWASP Logging Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
  - title: Understanding JSON Schema
    url: https://json-schema.org/understanding-json-schema/
  - title: PostgreSQL Documentation — Table Constraints
    url: https://www.postgresql.org/docs/current/ddl-constraints.html
---

# Authoritative State, Contract Boundaries, and Audit History

## Guidance

Protect data correctness by making system boundaries explicit, machine-enforced, and auditable.

### 1. Single Authoritative Source of Truth

- Server-side services and persistent storage own canonical domain state (balances, permissions, entitlements, state-machine transitions, billing/order records, and access policies).
- Clients transmit user intent and display server-confirmed results; client code must never compute authoritative outcomes or silently overwrite canonical records without server-side authorization and validation.
- Enforce critical invariants at the persistence layer (`NOT NULL`, `UNIQUE`, `CHECK`, foreign keys, idempotency keys, transactions) rather than trusting in-memory application checks alone.

### 2. Append-Only Audit and Ledger History

- Treat audit logs, financial/credit ledgers, event streams, and compliance snapshots as **append-only**.
- Never destructively mutate or silently delete committed historical entries to hide errors. Represent corrections as compensating or reversal entries referencing the original record ID, actor, UTC timestamp, and reason code.
- Ensure audit trails capture state transitions reliably without logging secrets, tokens, or unredacted sensitive credentials.

### 3. Authoritative Persisted State vs. Speculative / Optimistic UI State

- Keep transient client caches, optimistic mutations, and streaming previews strictly separated from committed server truth.
- Mark speculative state explicitly (e.g., pending IDs or optimistic status flags), reconcile deterministically against the authoritative server response, and roll back the optimistic view cleanly on timeout or `4xx`/`5xx` failure.
- Never persist unconfirmed streaming fragments or client-synthesized placeholders as authoritative history.

### 4. Schema and Contract Boundary Validation

- Validate and normalize every payload crossing a trust boundary—HTTP/RPC requests, webhooks, message queues, CLI arguments, file imports, and external API responses—using explicit typed schemas (JSON Schema, OpenAPI, Zod, Protobuf).
- Reject unknown or unpermitted writable fields (`additionalProperties: false` or explicit allowlists) to prevent mass-assignment and silent contract drift.
- Evolve persisted schemas and public APIs using expand-and-contract migrations (add backward-compatible fields → dual-write/backfill → migrate readers → deprecate and remove) unless a breaking release window and migration plan are explicitly approved.

## Verification

- Verify boundary schemas reject malformed payloads, invalid state transitions, and unexpected writable fields with explicit errors.
- Confirm database/storage constraints reject invariant violations even when application validation is bypassed.
- Verify ledger/audit tests assert compensating entries rather than in-place history overwrites.
- Simulate server errors (`409`/`500`/timeout) to confirm optimistic UI state reconciles or rolls back without corrupting persisted data.
