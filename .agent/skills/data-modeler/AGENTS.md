# Data Modeler Agent Rules

> Generated from 8 source rules for data-modeler v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Database Selection](rules/database-selection.md) | SQLite is viable for production single-node web applications when configured properly — never run web workloads with the default rollback journal: |
| high | reference | [Edge and Managed Database Patterns](rules/edge-and-managed-dbs.md) | Enable RLS on every public-schema table: Tables exposed via PostgREST without `ENABLE ROW LEVEL SECURITY` are world-readable/writable via the `anon` key. |
| high | decision | [Production Data Model Decision](rules/engineering-spec.md) | Select storage from consistency, access, latency, availability, residency, and operational requirements. Encode invariants with database constraints, choose indexes from measured query plans, and evol |
| high | reference | [Database Indexing](rules/indexing.md) | Apply to index choice, column order, selectivity, predicates, expression indexes, write cost, and measured query plans. |
| critical | reference | [Compatible Database Migrations](rules/migrations.md) | Apply to expand/backfill/switch/contract schema changes, lock risk, application compatibility, data reconciliation, rollback, and forward-fix decisions. |
| high | reference | [Query Optimization](rules/optimization.md) | Apply to query counts, execution plans, pagination, caching, contention, and measurement-driven optimization. |
| high | reference | [ORM and Query Builder Selection](rules/orm-selection.md) | Drizzle: Use `db.query.*.findMany({ with })` or explicit `leftJoin` / `inArray` batching; never issue queries inside `for` loops. |
| high | reference | [Relational Schema Design](rules/schema-design.md) | Apply to entities, keys, relationships, constraints, normalization, denormalization, tenancy, timestamps, and data lifecycle. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
