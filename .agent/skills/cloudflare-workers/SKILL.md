---
name: cloudflare-workers
description: Build Cloudflare Workers on workerd with isolate safety, SQLite Durable Objects, Hibernatable WebSockets, D1 batches, and KV/R2/Queues. Not for deploy-only work.
metadata:
  id: cloudflare-workers
  schema_version: 2.0.0
  type: hybrid
  category: backend
  risk_tier: high
  version: 4.0.0
  author: pikakit
  triggers: [build Cloudflare Worker API,Durable Objects SQLite WebSockets,Cloudflare D1 batch queries,KV R2 Queues bindings]
  negative_triggers: [deploy Cloudflare release only,Express Node.js server,Kubernetes clusters]
  coordinates_with: [cloudflare-deploy,api-architect,data-modeler,security-scanner]
  capabilities: [workerd-runtime,durable-objects,d1-sqlite-runtime,kv-r2-queues]
  entrypoints:
    wrangler-audit: {script: .agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts,network: false,read_only: true,args_template: [--root,"{project}",--format,json]}
  platforms: [cloudflare,workers,edge]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# Cloudflare Workers Runtime Engineering

Build fast, isolate-safe applications on Cloudflare's `workerd` runtime using explicit `Env` bindings, SQLite-backed Durable Objects, atomic D1 batches, and storage primitives matched to their consistency model.

## Core Principles

1. **Zero Cross-Request Global State**: V8 isolates persist across requests—never store per-request auth, buffers, or mutable tenant caches at module scope.
2. **Explicit Lifecycle Ownership**: Always attach post-response async work to `ctx.waitUntil()` and generate strict `Env` types with `wrangler types`.
3. **Match Storage to Consistency**: Use **Durable Objects (SQLite)** for strong consistency, coordination, locks, and WebSockets; **D1** for relational read-heavy data; **KV** only for eventually-consistent reads; **R2** for streamed blobs; **Queues** for durable async fan-out.
4. **Atomic & Parameterized Data Access**: Use `env.DB.batch()` for D1 atomicity, stay under 100 bound parameters per statement, and bind every variable with `?`.

## Workflow

1. Configure `wrangler.jsonc` with a pinned `compatibility_date`, `nodejs_compat` (when needed), explicit bindings, and run `wrangler types`.
2. Structure HTTP handlers (e.g., Hono or standard `ExportedHandler<Env>`) with request-scoped state and `ctx.waitUntil()` for background telemetry/writes.
3. Choose the exact Cloudflare primitive (DO SQLite, D1, KV, R2, Queues) based on consistency, write rate, and payload size.
4. Verify locally with `wrangler dev` / `@cloudflare/vitest-pool-workers` across isolate reuse, batch limits, WebSocket hibernation, and queue retries.
5. Hand off deployment, secrets parity, and remote D1 migrations to `cloudflare-deploy`.

## LLM Red Flags

- Mutating module-level globals/Maps per request (leaks tenant data or state across concurrent requests in the same V8 isolate).
- Starting fire-and-forget async promises without `ctx.waitUntil()` (silently terminated as soon as the `Response` completes).
- Running interactive `BEGIN` / `COMMIT` statements on D1 instead of `env.DB.batch([...])`.
- Passing >100 bound parameters in a single D1 SQL statement without chunking.
- Using KV's 60-second eventually-consistent edge cache for auth token revocation, distributed locks, or strict rate limiting.
- Performing external `fetch()` or slow I/O inside `state.blockConcurrencyWhile()` (stalls every queued request to that Durable Object and risks deadlock).
- Using legacy `server.accept()` WebSockets instead of Hibernatable `this.ctx.acceptWebSocket(server)` + `serializeAttachment()`.

## Resource Map (4 Rules)

Load only the rule matching the active binding; compact manifest in [AGENTS.md](AGENTS.md).

| File | Focus |
|---|---|
| [workerd-isolate-and-compat.md](rules/workerd-isolate-and-compat.md) | V8 isolate safety, `nodejs_compat`, `ctx.waitUntil()`, Static Assets, `wrangler types` |
| [durable-objects-sqlite-ws.md](rules/durable-objects-sqlite-ws.md) | SQLite-backed DOs, Hibernatable WebSockets, `blockConcurrencyWhile`, idempotent alarms |
| [d1-batch-and-migrations.md](rules/d1-batch-and-migrations.md) | Atomic `db.batch()`, 100-param chunking, strict `?` binding, local vs remote parity |
| [kv-r2-queues-bindings.md](rules/kv-r2-queues-bindings.md) | KV consistency/write limits, R2 conditional writes & streaming, Queues `ack`/`retry`/DLQ |

## CLI

```bash
# Offline static audit of Wrangler bindings, compatibility_date, .dev.vars, and D1 migrations
node --import tsx .agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts [targetDir] [--root <dir>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [wrangler]` in text mode), `1` errors found, `2` invalid flags or runtime error.

## Boundaries

- Route `wrangler deploy`, staged version rollouts, `wrangler rollback`, and remote D1 migration execution gates to `cloudflare-deploy`.
- Route general API contract design to `api-architect` and schema normalization to `data-modeler`.
