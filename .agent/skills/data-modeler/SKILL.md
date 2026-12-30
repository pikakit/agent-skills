---
name: data-modeler
description: Design database schemas, choose databases, plan migrations, add indexes, and fix N+1 queries. Not for API transport or UI.
metadata:
  id: data-modeler
  schema_version: "2.0.0"
  type: hybrid
  category: data
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [design a database schema, choose a database, plan a migration, add an index, fix an N+1 query]
  negative_triggers: [design API transport, build application UI, administer a database server]
  coordinates_with: [api-architect, nodejs-pro, python-pro, security-scanner]
  capabilities: [data-modeling, database-selection, indexing, migration-planning, query-analysis]
  entrypoints:
    schema-validate: {script: .agent/skills/data-modeler/scripts/schema_validator.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [postgresql, sqlite, managed-databases]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Data Modeling

Design data around invariants, access patterns, concurrency, lifecycle, and recovery rather than a preferred database or ORM.

## Workflow

1. Record entities, invariants, ownership, retention, sensitivity, consistency, and expected scale.
2. Capture read/write paths and transaction boundaries before selecting storage.
3. Model constraints in the database (`NOT NULL`, `UNIQUE`, `CHECK`, FK `ON DELETE`, RLS) where the engine enforces them.
4. Choose keys (`uuidv7()`, ULID, BIGINT) and indexes from measured query plans (`EXPLAIN (ANALYZE, BUFFERS)`).
5. Design migrations as expand, backfill, verify, switch, and contract phases with bounded locks.
6. Define backup, restore, rollback, observability, and data-quality gates.
7. Verify with representative volume, concurrency, and failure cases.

## LLM Red Flags

- Running blocking `CREATE INDEX` on hot production tables instead of `CREATE INDEX CONCURRENTLY`.
- Dropping or renaming columns in a single step instead of expand-backfill-switch-contract migrations.
- Banning SQLite on web apps without checking WAL mode (`journal_mode=WAL; busy_timeout`), or exceeding Cloudflare D1's 100 bound-parameter SQL limit.
- Claiming Prisma cannot run on Edge (Prisma 6.16+/7 pure-TS client + driver adapters support Workers/D1/Edge) or that Drizzle requires manual joins (ignoring Relational Queries `db.query.*.findMany({ with })`).
- Running DDL migrations through PgBouncer transaction poolers (Neon/Supabase) instead of a direct/session connection, or leaking Supabase `service_role` keys / omitting RLS policies.
- Executing database queries inside loops (N+1) or deep `OFFSET` pagination on large tables.

## Routing

| Concern | Read |
|---|---|
| Storage engine (PG 17/18, SQLite WAL, D1, Turso, Neon, Supabase, Convex) | [database-selection.md](rules/database-selection.md) |
| Edge & managed DB traps (RLS, poolers, D1 batch/limits, Convex) | [edge-and-managed-dbs.md](rules/edge-and-managed-dbs.md) |
| Schema and relationships | [schema-design.md](rules/schema-design.md) |
| ORM or query builder (Drizzle, Prisma 7, Kysely) | [orm-selection.md](rules/orm-selection.md) |
| Index design | [indexing.md](rules/indexing.md) |
| Query plans and N+1 | [optimization.md](rules/optimization.md) |
| Online schema change | [migrations.md](rules/migrations.md) |
| Cross-cutting gate | [engineering-spec.md](rules/engineering-spec.md) |
| Automated schema check (Prisma / SQL / JSON Schema) | [schema_validator.ts](scripts/schema_validator.ts) *(run via `schema-validate` entrypoint)* |

## CLI

```bash
# Direct / consumer repo execution
node --import tsx .agent/skills/data-modeler/scripts/schema_validator.ts [targetDir] [--root <dir>] [--format text|json]

# Integrated kit checklist / verification suite
npm run checklist -- [project]
npm run verify -- [project] --url <url>
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints warning details in text mode), `1` schema errors found, `2` invalid flags or read failure.

## Release Gate

Require reviewed constraints, migration rehearsal, backup/restore evidence, bounded lock impact, application compatibility across rollout versions, data reconciliation, and a tested rollback or forward-fix. Never apply destructive changes without explicit approval.
