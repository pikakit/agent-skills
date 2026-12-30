---
title: ORM and Query Builder Selection
kind: reference
impact: high
tags: [database, orm, query-builder, drizzle, prisma, kysely]
applies_to: [typescript, python, relational-databases]
last_reviewed: "2026-12-30"
sources:
  - title: Prisma ORM Documentation
    url: https://www.prisma.io/docs/orm
  - title: Prisma Database Drivers and Adapters
    url: https://www.prisma.io/docs/orm/overview/databases/database-drivers
  - title: Drizzle ORM Overview
    url: https://orm.drizzle.team/docs/overview
  - title: Drizzle Relational Queries
    url: https://orm.drizzle.team/docs/rqb
---

# ORM & Query Builder Selection

> Match the ORM or query builder to SQL control, migration workflow, bundle constraints, and runtime adapters.

## Scope

Apply to selecting an ORM or query builder across Node.js, Edge/Workers (Cloudflare Workers, D1, Vercel Edge), and Python backends.

## Guidance

### Decision Tree

```text
What is your primary priority?
├── SQL-first TypeScript schema + tiny bundle + relational & SQL builder APIs
│   └── Drizzle ORM (SQL builder + db.query Relational Queries)
├── Declarative .prisma schema + mature migrations + Prisma 7 driver adapters
│   └── Prisma ORM (v6.16+/v7 pure-TS client runs on Node AND Edge/Workers/D1)
├── Pure SQL query builder without a separate schema DSL
│   └── Kysely (maximum SQL control, inferred types)
├── Complex raw SQL / database-specific features
│   └── Driver (pg, postgres.js, better-sqlite3, D1) + typed query wrapper
└── Python ecosystem
    └── SQLAlchemy 2.0 (async) or Django ORM
```

### Comparison Matrix (2026)

| Feature | Drizzle | Prisma (v6.16+ / v7) | Kysely |
|---------|---------|----------------------|--------|
| Edge / Workers ready | Yes (HTTP/D1/libSQL drivers) | **Yes** (Rust-free pure-TS client + driver adapters: `@prisma/adapter-d1`, `-neon`, `-pg`, `-libsql`) | Yes (dialect adapters) |
| Schema definition | TypeScript (`pgTable`, `sqliteTable`) | Declarative `.prisma` schema | External SQL + generated TS types |
| Migrations | `drizzle-kit generate` / `migrate` | `prisma migrate dev` / `deploy` | Custom / external SQL migrations |
| Relations API | **Relational Queries** (`db.query.*.findMany({ with })`) + explicit joins | `include` / `select` + relation joins | Explicit typed `leftJoin`/`innerJoin` |
| SQL control | High (1:1 SQL builders + `sql` tag) | Medium (`$queryRaw` escape hatch) | Very high (typed SQL AST) |
| Type safety | Full TypeScript inference | Full generated client types | Full TypeScript inference |

### Code Comparison — Fetching Users with Posts

```typescript
// 1. Drizzle Relational Queries (single optimized query, no manual join boilerplate)
const usersWithPosts = await db.query.users.findMany({
  where: (users, { eq }) => eq(users.id, userId),
  with: {
    posts: { columns: { id: true, title: true } },
  },
});

// 2. Drizzle SQL Builder (when explicit SQL joins/aggregates are needed)
const rows = await db
  .select({ userId: users.id, postTitle: posts.title })
  .from(users)
  .leftJoin(posts, eq(posts.authorId, users.id))
  .where(eq(users.id, userId));

// 3. Prisma 7 (Edge-compatible via driver adapter + explicit field selection)
import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaClient } from './generated/prisma/client';

const prisma = new PrismaClient({ adapter: new PrismaD1(env.DB) });
const user = await prisma.user.findUnique({
  where: { id: userId },
  select: { id: true, email: true, posts: { select: { id: true, title: true } } },
});

// 4. Kysely (explicit SQL builder)
const result = await db
  .selectFrom('users')
  .leftJoin('posts', 'posts.author_id', 'users.id')
  .where('users.id', '=', userId)
  .select(['users.id', 'posts.title'])
  .execute();
```

### N+1 & Performance Discipline Across ORMs

- **Drizzle**: Use `db.query.*.findMany({ with })` or explicit `leftJoin` / `inArray` batching; never issue queries inside `for` loops.
- **Prisma**: Prefer `select` over `include` to avoid over-fetching columns, keep nested relation depth `<= 2`, and enable relation joins / query logging to inspect emitted SQL.
- **Kysely**: Compose joins or `jsonArrayFrom` / `jsonObjectFrom` helpers explicitly.

### Anti-Patterns

| Don't | Do |
|-------|----|
| Reject Prisma on Edge assuming legacy Rust engines | Use Prisma 6.16+/7 pure-TS client + driver adapters, or Drizzle if SQL-first fits better |
| Claim Drizzle forces manual joins for all relations | Use Drizzle Relational Queries (`db.query.*.findMany({ with })`) for nested reads |
| Nest `include` 3+ levels deep without profiling | Narrow with `select` and inspect `EXPLAIN ANALYZE` |
| Use `SELECT *` / unprojected ORM fetches on wide tables | Project only required columns |

## Verification

Benchmark representative transactions, relational reads, bulk inserts, and migrations in the target runtime (Node or Edge/Workers). Inspect emitted SQL and query plans, verify connection/adapter lifecycle, and confirm a raw SQL escape hatch exists for advanced database features.

## Related

| File | When to Read |
|------|-------------|
| [database-selection.md](database-selection.md) | Choose storage engine first |
| [edge-and-managed-dbs.md](edge-and-managed-dbs.md) | Edge adapters, poolers, and D1/Supabase/Neon rules |
| [optimization.md](optimization.md) | N+1 prevention and `EXPLAIN ANALYZE` |
| [SKILL.md](../SKILL.md) | Modeling workflow and CLI validator |
