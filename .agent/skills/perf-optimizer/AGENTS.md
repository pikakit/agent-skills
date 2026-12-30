# Perf Optimizer Agent Rules

> Generated from 6 source rules for perf-optimizer v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Backend Patterns: Anti-Patterns](rules/backend-patterns-anti-patterns.md) | Database and caching optimization patterns for backend performance. Profile first, optimize second. |
| high | reference | [Backend Patterns: Connection Pooling](rules/backend-patterns-connection-pooling.md) | Covers: Connection Pooling; Why It Matters; Configuration. |
| high | process | [Backend Patterns: Database Query Optimization](rules/backend-patterns-database-query-optimization.md) | Covers: Database Query Optimization; Indexing Strategy; Query Analysis. |
| high | reference | [Backend Patterns: N+1 Query Detection & Fix](rules/backend-patterns-n-1-query-detection-fix.md) | Covers: N+1 Query Detection & Fix; Detection Signs; The Problem. |
| high | reference | [Backend Patterns: Pagination Patterns](rules/backend-patterns-pagination-patterns.md) | Covers: Pagination Patterns; Offset Pagination (Simple, for small datasets); Cursor Pagination (Efficient, for large datasets). |
| high | reference | [Backend Patterns: Redis Caching Patterns](rules/backend-patterns-redis-caching-patterns.md) | Apply to backend caching in Node.js services using Redis: cache-aside reads, write invalidation vs write-through, stampede protection, TTL discipline, and key naming. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
