---
title: Edge and Managed Database Patterns
kind: reference
impact: high
tags: [supabase, rls, neon, pooling, cloudflare-d1, turso, convex]
applies_to: [postgresql, sqlite, managed-databases]
last_reviewed: "2026-12-30"
sources:
  - title: Cloudflare D1 Worker API
    url: https://developers.cloudflare.com/d1/worker-api/d1-database/
  - title: Supabase Row Level Security
    url: https://supabase.com/docs/guides/database/postgres/row-level-security
  - title: Neon Connection Pooling
    url: https://neon.com/docs/connect/connection-pooling
  - title: Turso Documentation
    url: https://docs.turso.tech/introduction
  - title: Convex Mutation Functions
    url: https://docs.convex.dev/functions/mutation-functions
---

# Edge & Managed Database Patterns

> Operational traps and safe patterns for Supabase, Neon, Cloudflare D1, Turso/libSQL, and Convex.

## Scope

Apply when deploying schemas, queries, or transactions onto managed serverless Postgres (Supabase, Neon), edge SQLite (Cloudflare D1, Turso/libSQL), or reactive backends (Convex).

## Guidance

### 1. Supabase (RLS & `service_role` Isolation)

- **Enable RLS on every public-schema table**: Tables exposed via PostgREST without `ENABLE ROW LEVEL SECURITY` are world-readable/writable via the `anon` key.
- **Never leak `service_role` (or `sb_secret_*`)**: It bypasses RLS entirely — restrict strictly to trusted server environments and never import into `NEXT_PUBLIC_*` / `VITE_*` client code.
- **Index RLS filter columns & wrap `auth.uid()` in `(select ...)`**: Calling `(select auth.uid())` evaluates once per query via PostgreSQL initPlan instead of per row.

```sql
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE INDEX CONCURRENTLY idx_documents_owner_id ON public.documents (owner_id);

CREATE POLICY "Users read own documents"
  ON public.documents
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);
```

- **Connection strings**: Use the **Transaction Pooler (`:6543`)** for serverless/edge requests (disable prepared statements if required by driver) and the **Direct / Session Pooler (`:5432`)** for DDL migrations.

### 2. Neon (Pooled vs Direct Connections & Branching)

- **Two distinct env vars**: Point runtime serverless/Edge traffic at `DATABASE_URL` (the `-pooler` PgBouncer endpoint in transaction mode) and migrations at `DIRECT_URL` (unpooled endpoint) — PgBouncer transaction pooling breaks advisory locks and session-scoped DDL used by `prisma migrate deploy` / `drizzle-kit migrate`.
- **Cold starts & idle timeouts**: Account for compute wake latency when scale-to-zero is active; configure retry/backoff and keep connection pools small (`max: 1–5`) per serverless isolate.
- **Preview branches**: Rehearse migrations on ephemeral Neon branches before merging to production.

### 3. Cloudflare D1 & Turso / libSQL (Batching & Parameter Limits)

- **Use `db.batch([...])` for atomic multi-statement writes**: D1 does not support interactive multi-round-trip SQL transactions over HTTP; `env.DB.batch(statements)` executes sequentially inside a single SQLite transaction and rolls back on error.
- **Respect D1's 100 bound-parameter limit per SQL statement**: Chunk bulk inserts and `WHERE id IN (?, ?, ...)` queries into slices of `<= 100` bound parameters (or fewer when inserting multiple columns per row!).

```typescript
const MAX_D1_PARAMS = 100;

async function fetchUsersByIds(db: D1Database, ids: string[]) {
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < ids.length; i += MAX_D1_PARAMS) {
    const chunk = ids.slice(i, i + MAX_D1_PARAMS);
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      db.prepare(`SELECT id, email FROM users WHERE id IN (${placeholders})`).bind(...chunk),
    );
  }
  const results = await db.batch<UserRow>(statements);
  return results.flatMap(r => r.results);
}
```

- **Read replication consistency**: For D1 read replicas use the D1 Sessions API (`db.withSession('first-primary')` or bookmark tokens) to guarantee read-your-own-writes; for Turso embedded replicas route critical read-after-write flows after sync or directly to primary.

### 4. Convex (Deterministic Mutations vs Actions)

- **Mutations must be pure and deterministic**: Convex automatically retries mutations on Optimistic Concurrency Control (OCC) conflicts. Never perform `fetch()`, send emails, charge Stripe, or rely on non-deterministic external state inside a `mutation`.
- **Put external I/O in `action` functions**: Call external APIs inside an `action`, then persist results atomically via `ctx.runMutation(...)` (or schedule an action from a mutation via `ctx.scheduler.runAfter(0, ...)`).
- **Authorize every public function**: Validate `ctx.auth.getUserIdentity()` and document ownership at the start of every public `query`, `mutation`, and `action`; mark internal helpers with `internalMutation` / `internalQuery`.

## Verification

Test Supabase RLS under both `anon` and cross-tenant `authenticated` JWTs; confirm `service_role` never appears in client bundles; run migrations against Neon `DIRECT_URL` while runtime uses pooled `DATABASE_URL`; test D1 queries with >100 IDs to verify chunking and rollback on batch error; verify Convex mutations contain zero external network calls and enforce auth checks.

## Related

| File | When to Read |
|------|-------------|
| [database-selection.md](database-selection.md) | Storage engine matrix and SQLite WAL config |
| [orm-selection.md](orm-selection.md) | Prisma 7 adapters, Drizzle, and Kysely |
| [migrations.md](migrations.md) | Zero-downtime expand-contract schema migrations |
| [SKILL.md](../SKILL.md) | Modeling workflow and CLI validator |
