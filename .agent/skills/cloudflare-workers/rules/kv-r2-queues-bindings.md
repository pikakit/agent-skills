---
title: Cloudflare KV, R2, and Queues Binding Semantics
summary: Respect KV's 60-second eventual consistency and 1 write/sec per key limit, use R2 conditional writes and streaming, and design idempotent Queues consumers with explicit ack/retry and DLQs.
kind: reference
impact: standard
tags: [cloudflare-workers, kv, r2, queues]
applies_to: [cloudflare, workers, edge]
last_reviewed: "2026-12-30"
sources:
  - title: How Workers KV Works
    url: https://developers.cloudflare.com/kv/concepts/how-kv-works/
  - title: Cloudflare R2 Workers API Reference
    url: https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
  - title: Cloudflare Queues Batching and Retries
    url: https://developers.cloudflare.com/queues/configuration/batching-retries/
---

# Cloudflare KV, R2, and Queues Binding Semantics

## Guidance

### 1. Workers KV — Eventually Consistent Read Cache Only

- **60-second propagation window**: Writes/deletes take up to 60 seconds to become globally visible across edge caches (negative caches for missing keys also cache up to `cacheTtl`, default 60s).
- **1 write/second per key limit**: Concurrent updates to the same key fail with `429` or lose updates (no compare-and-swap).
- **Use KV for**: Read-heavy feature flags, public catalog snapshots, routing tables, and pre-rendered HTML fragments.
- **Never use KV for**: Auth session/token revocation, distributed locks, financial counters, deduplication keys, or strict rate limiting—use **Durable Objects (SQLite)** instead.

### 2. R2 Object Storage — Streaming and Conditional Writes

- **Stream, never buffer large payloads**: Workers isolates have a 128 MB memory cap; pass `request.body` directly to `env.BUCKET.put(key, request.body, { httpMetadata })` and return `obj.body` directly in `new Response(obj.body, ...)`.
- **Conditional writes for concurrency safety**: Use `onlyIf: { etagMatches }` for optimistic concurrency updates or `onlyIf: { etagDoesNotMatch: '*' }` for create-if-absent guards without an external lock.
- **Multipart uploads**: Use `createMultipartUpload` / `uploadPart` / `complete` for objects larger than a few tens of megabytes or resumable client uploads (prefer presigned URLs for direct browser uploads).
- Always validate and normalize object keys server-side (`tenantId/prefix/uuid`) so untrusted input cannot overwrite another tenant's prefix.

### 3. Cloudflare Queues — At-Least-Once Delivery and DLQs

- **Idempotent consumers are mandatory**: Queues guarantee at-least-once delivery; deduplicate every side effect by a stable business key (e.g., D1 `UNIQUE` constraint or DO SQLite key) before mutating external state.
- **Per-message acknowledgment**: Prefer `message.ack()` and `message.retry({ delaySeconds })` over letting one poison message fail and replay an entire batch.
- **Configure a Dead Letter Queue (`dead_letter_queue`)** alongside explicit `max_retries`, `max_batch_size`, and `max_batch_timeout` in `wrangler.jsonc` so permanently failing messages are quarantined for inspection rather than dropped.
- Keep message payloads small (pass R2 object keys or D1 row IDs rather than embedding large binary blobs) and enforce total per-message size limits.
