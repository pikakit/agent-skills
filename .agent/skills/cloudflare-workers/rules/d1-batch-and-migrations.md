---
title: Cloudflare D1 Batch Transactions, Parameter Limits, and Migrations
summary: Execute atomic D1 writes via env.DB.batch() instead of interactive BEGIN/COMMIT, chunk statements under the 100-bound-parameter limit, bind all values with ?, and preserve local/remote migration parity.
kind: code
impact: high
tags: [cloudflare-workers, d1, sqlite, migrations]
applies_to: [cloudflare, workers, edge]
last_reviewed: "2026-12-30"
sources:
  - title: Cloudflare D1 Workers Binding API
    url: https://developers.cloudflare.com/d1/worker-api/d1-database/
  - title: Cloudflare D1 Platform Limits
    url: https://developers.cloudflare.com/d1/platform/limits/
  - title: Cloudflare D1 Migrations Reference
    url: https://developers.cloudflare.com/d1/reference/migrations/
---

# Cloudflare D1 Batch Transactions, Parameter Limits, and Migrations

D1 executes statements over an HTTP/RPC boundary rather than a sticky TCP session: interactive `BEGIN`/`COMMIT` statements are unsupported, and every SQL statement is capped at **100 bound parameters**.

## Incorrect

```typescript
// Interactive BEGIN/COMMIT fails on D1 + string interpolation enables SQLi + >100 params fails
async function insertItems(db: D1Database, tenantId: string, items: Array<{ id: string; name: string }>) {
  await db.exec('BEGIN TRANSACTION'); // BAD: D1 rejects manual transaction control
  const values = items.map(i => `('${i.id}', '${tenantId}', '${i.name}')`).join(','); // SQLi!
  await db.exec(`INSERT INTO items (id, tenant_id, name) VALUES ${values}`);
  await db.exec('COMMIT');
}
```

Unparameterized SQL invites injection, manual `BEGIN`/`COMMIT` breaks on D1's stateless protocol, and single multi-row inserts with `>33` 3-column rows exceed D1's 100 bound parameter limit.

## Correct

```typescript
// Atomic db.batch() + strict `?` binding + chunking strictly <= 100 bound params per statement
const D1_MAX_BOUND_PARAMS = 100;

interface ItemRow {
  id: string;
  name: string;
  priceCents: number;
}

export async function upsertItemsAtomic(
  db: D1Database,
  tenantId: string,
  items: readonly ItemRow[],
): Promise<void> {
  if (items.length === 0) return;

  const colsPerRow = 4;
  const maxRowsPerStmt = Math.floor(D1_MAX_BOUND_PARAMS / colsPerRow); // 25 rows = 100 params
  const statements: D1PreparedStatement[] = [];

  for (let offset = 0; offset < items.length; offset += maxRowsPerStmt) {
    const chunk = items.slice(offset, offset + maxRowsPerStmt);
    const placeholders = chunk.map(() => '(?, ?, ?, ?)').join(', ');
    const params = chunk.flatMap(item => [item.id, tenantId, item.name, item.priceCents]);

    statements.push(
      db
        .prepare(
          `INSERT INTO items (id, tenant_id, name, price_cents) VALUES ${placeholders}
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, price_cents = excluded.price_cents`,
        )
        .bind(...params),
    );
  }

  // db.batch() executes all statements sequentially inside a single atomic D1 transaction
  await db.batch(statements);
}
```

Operational rules for local vs. remote parity:
- Apply numbered SQL migrations (`migrations/0001_init.sql`) locally (`wrangler d1 migrations apply <db> --local`) in CI and test suites before touching `--remote`.
- Never embed `BEGIN`/`COMMIT` inside migration files—Wrangler wraps each migration file in a transaction automatically.
- Use `db.prepare(...).bind(...).first<Row>()` or `.all<Row>()` with explicit column lists instead of `SELECT *`, and chunk `IN (?, ?, ...)` clauses to stay below 100 parameters.
- Hand off production `--remote` migration approval, backups, and expand-contract rollout ordering to `cloudflare-deploy`.

## Verification

- Test inserting `>100` rows (triggering multi-chunk `db.batch()`) and verify atomicity by forcing a constraint error in the final chunk and confirming zero partial rows persist.
- Test adversarial string values (`"'; DROP TABLE items; --"`) to verify strict parameter binding.
- Apply all migrations cleanly against a fresh `--local` D1 instance before running integration tests.
