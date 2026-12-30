---
title: Database Selection
kind: reference
impact: high
tags: [database, architecture, selection, postgresql, sqlite, d1, edge]
applies_to: [postgresql, sqlite, managed-databases]
last_reviewed: "2026-12-30"
sources:
  - title: PostgreSQL Documentation
    url: https://www.postgresql.org/docs/current/
  - title: PostgreSQL UUID Functions
    url: https://www.postgresql.org/docs/current/functions-uuid.html
  - title: SQLite Write-Ahead Logging
    url: https://www.sqlite.org/wal.html
  - title: Cloudflare D1 Documentation
    url: https://developers.cloudflare.com/d1/
---

# Database Selection

> Choose storage from consistency, write concurrency, runtime topology, and ops constraints — not habit.

## Scope

Apply to selecting a storage engine across self-hosted PostgreSQL, SQLite (WAL), Cloudflare D1, Turso/libSQL, Neon, Supabase, PlanetScale, and Convex.

## Guidance

### Decision Tree

```text
What are your primary constraints?
├── Full relational SQL + extensions (pgvector, PostGIS, JSON_TABLE, PG 18 uuidv7())
│   ├── Self-hosted / VPS / Kubernetes -> PostgreSQL 17/18
│   ├── Serverless branching + scale-to-zero -> Neon
│   └── Managed PG + Auth + RLS + Storage/Realtime -> Supabase
├── Cloudflare Workers / Edge SQLite
│   ├── Native Cloudflare Workers binding -> Cloudflare D1
│   └── Global embedded replicas / multi-cloud edge -> Turso (libSQL)
├── Single-node VPS web app, local-first, CLI, or desktop
│   └── SQLite with WAL mode (PRAGMA journal_mode=WAL; busy_timeout=5000)
├── Reactive TypeScript full-stack backend with transactional functions
│   └── Convex
└── Horizontally sharded Vitess MySQL or managed Postgres
    └── PlanetScale (paid tiers; verify current plan pricing & engine)
```

### Comparison Matrix

| Database | Strengths | Concurrency / Runtime Notes | Key Trade-offs |
|----------|-----------|-----------------------------|----------------|
| **PostgreSQL 17/18** | Full ACID SQL, `JSON_TABLE` (PG 17), native `uuidv7()` (PG 18), `pgvector` HNSW, RLS | High concurrent writes; requires pooler for serverless | Requires ops/backups if self-hosted |
| **Neon** | Serverless PostgreSQL, copy-on-write branching, scale-to-zero | Use pooled URL (`-pooler`) for app, direct URL for DDL migrations | Cold start after idle scale-to-zero |
| **Supabase** | Managed PostgreSQL + Auth, Storage, Realtime, Edge Functions | PostgreSQL RLS enforces tenant isolation at DB layer | Never expose `service_role` key client-side |
| **Cloudflare D1** | Serverless SQLite bound directly inside Workers (`env.DB`) | Global read replication via Sessions API; 100 bound-param limit per query | Single-writer per DB; prefer `db.batch()` |
| **Turso (libSQL)** | Edge SQLite with embedded local replicas & multi-tenant DB-per-tenant | Sub-millisecond local reads; HTTP/libSQL writes | Eventual consistency on replicas unless primary-routed |
| **SQLite (WAL)** | Zero network latency, single-file simplicity, Litestream backups | Great for single-node read-heavy web apps with WAL + `busy_timeout` | Single-node writer ceiling (no multi-primary writes) |
| **Convex** | End-to-end typed TypeScript schema, ACID mutations, real-time reactivity | Deterministic mutations + OCC retries; external I/O in Actions | Non-SQL query model; managed platform coupling |
| **PlanetScale** | Sharded Vitess MySQL (and managed Postgres offerings); supports foreign keys | High throughput, non-blocking online schema changes | Paid-only (no free hobby tier); verify engine limits |

### SQLite Production Configuration (WAL Mode)

SQLite **is** viable for production single-node web applications when configured properly — never run web workloads with the default rollback journal:

```typescript
import Database from 'better-sqlite3';

const db = new Database('app.db');
db.pragma('journal_mode = WAL');       // Concurrent readers + single writer
db.pragma('busy_timeout = 5000');      // Wait up to 5s instead of throwing SQLITE_BUSY
db.pragma('synchronous = NORMAL');     // Safe & fast durability in WAL mode
db.pragma('foreign_keys = ON');        // Enforce FK constraints (off by default!)
```

### Runtime Connection Patterns

```typescript
// PostgreSQL 17/18 (node-postgres)
import { Pool } from 'pg';
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });

// Neon (serverless HTTP/WebSocket driver for Edge/Serverless)
import { neon } from '@neondatabase/serverless';
const sql = neon(process.env.DATABASE_URL!);

// Cloudflare D1 (Workers binding — no connection URL needed)
const { results } = await env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(userId).all();

// Turso (libSQL)
import { createClient } from '@libsql/client';
const turso = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
```

### Anti-Patterns

| Don't | Do |
|-------|----|
| Ban SQLite on all web apps | Use SQLite + WAL + `busy_timeout` for single-node apps; Postgres when multi-node/heavy writes demand it |
| Assume PlanetScale has a free tier or lacks FKs | Verify current paid pricing and FK/Vitess behavior |
| Ignore connection pooling on serverless Postgres | Use Neon/Supabase poolers for app traffic and direct URLs for migrations |
| Pick a database by trend instead of workload | Match write concurrency, latency, consistency, and runtime bindings |

## Verification

Validate storage selection against representative read/write concurrency, latency, backup/restore (e.g. PITR or Litestream), residency, and cost projections. Record rejected alternatives and migration boundaries.

## Related

| File | When to Read |
|------|-------------|
| [edge-and-managed-dbs.md](edge-and-managed-dbs.md) | Supabase RLS, Neon poolers, D1/Turso batching, Convex mutations |
| [orm-selection.md](orm-selection.md) | Choosing Drizzle, Prisma 7, or Kysely |
| [schema-design.md](schema-design.md) | Relational schema constraints and keys |
| [SKILL.md](../SKILL.md) | Modeling workflow and LLM red flags |
