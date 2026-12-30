---
title: "Design Offline-First Storage, Sync Queues, and Mobile APIs"
summary: "Read from a local source of truth, queue mutations in an idempotent persistent outbox with explicit conflict resolution, use cursor pagination, and support version gating."
kind: reference
impact: high
tags:
  - mobile
  - offline-first
  - sync
  - storage
  - api
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Build an Offline-First App on Android"
    url: "https://developer.android.com/topic/architecture/data-layer/offline-first"
  - title: "Android App Architecture Data Layer"
    url: "https://developer.android.com/topic/architecture"
---

# Design Offline-First Storage, Sync Queues, and Mobile APIs

## Guidance

Mobile networks transition constantly between Wi-Fi, 5G, flaky elevators, and airplane mode. Treat offline as a normal operating state rather than an exception.

### Local Source of Truth & Persistent Outbox

1. **Read locally first**: UI observes the local database (SQLite/Room/Drift/SwiftData/WatermelonDB); background sync reconciles remote changes into the same store.
2. **Persistent mutation outbox**: Write user actions locally with a client-generated UUID and an **idempotency key**, enqueue a durable sync record (`pending` → `in_flight` → `acked` | `failed`), and retry with exponential backoff + jitter when connectivity returns.
3. **Never lose work on app kill**: Persist the outbox in SQLite/Room/SwiftData (not in-memory Redux/Zustand state) so mutations survive OS termination.

### Explicit Conflict Resolution

Choose conflict semantics per entity before writing sync code:

| Strategy | Best For | Mechanics |
|---|---|---|
| **Server-authoritative / Last-Write-Wins (LWW)** | Preferences, read markers, single-user settings | Server timestamp or monotonic version wins; simple, risks silent overwrite on shared records |
| **Field-level merge / Delta patch** | Profiles, task metadata | Send changed fields + base version (`If-Match` / ETag) so orthogonal edits merge cleanly |
| **CRDT / Operational Transform** | Collaborative notes, shared lists | Mathematically convergent merge without central lock |
| **Explicit user merge prompt** | High-value documents, financial edits | Surface conflict diff when `409 Conflict` returns a newer server version |

### Mobile-Friendly APIs & App Versioning

- **Cursor pagination, not offset**: Offset pagination duplicates or skips rows whenever new items arrive in live feeds. Return `{ items, nextCursor, hasMore }`.
- **Trim payloads & batch requests**: Return mobile-specific projections (avoid desktop mega-objects), enable Brotli/gzip compression, support `ETag` / `If-None-Match` (`304 Not Modified`), and upload large media via resumable chunked uploads (`tus` or presigned multipart URLs).
- **Version check & forced-upgrade contract**: Send `X-App-Version`, `X-Platform`, and `X-OS-Version` headers on API calls; maintain a lightweight version-policy endpoint supporting `ok`, `soft_update` (dismissible banner), and `force_update` (blocking store link) because older binary versions remain installed for months.
