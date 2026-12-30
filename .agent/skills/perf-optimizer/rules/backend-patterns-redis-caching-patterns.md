---
title: "Backend Patterns: Redis Caching Patterns"
kind: reference
impact: high
tags: [backend-patterns-redis-caching-patterns, redis, caching, stampede]
applies_to: [web, node]
last_reviewed: "2026-12-30"
sources:
  - title: Redis Common Patterns
    url: https://redis.io/docs/latest/develop/use/patterns/
---

# Backend Patterns: Redis Caching Patterns

## Scope

Apply to backend caching in Node.js services using Redis: cache-aside reads, write invalidation vs write-through, stampede protection, TTL discipline, and key naming.

## Guidance

> Database and caching optimization patterns for backend performance. **Profile first, optimize second.**

### Cache-Aside Pattern (Most Common)

Guard `REDIS_URL` explicitly at startup and always attach a bounded TTL (with small random jitter for hot keys):

```typescript
import { Redis } from 'ioredis';

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) {
  throw new Error('REDIS_URL environment variable must be configured');
}

const redis = new Redis(redisUrl);

async function getUser(userId: string) {
  const key = `v1:user:${userId}`;

  // 1. Check cache
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached) as User;

  // 2. Cache miss -> fetch from DB
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return null;

  // 3. Populate cache with TTL + jitter (prevents synchronized expiry)
  const ttlSeconds = 3600 + Math.floor(Math.random() * 120);
  await redis.set(key, JSON.stringify(user), 'EX', ttlSeconds);

  return user;
}
```

### TTL Guidelines

| Data Type | TTL | Reason |
|-----------|-----|--------|
| Static config | 24h | Rarely changes |
| User profile | 1h | Occasional updates |
| Product listings | 15–30 min | Moderate churn |
| Real-time data | 30s–5 min | Freshness critical |
| Computed aggregates | 5–15 min | Expensive to compute |
| Search results | 5 min | Changes frequently |

### Cache-Aside Write Invalidation vs Write-Through

Deleting stale keys on DB write is **Cache-Aside Invalidation** (the next read repopulates the cache). True **Write-Through** updates the database AND immediately writes the fresh value into Redis (`redis.set`) on the write path:

```typescript
// Cache-Aside Invalidation: update DB, then delete stale cache keys
async function updateUser(userId: string, data: UserUpdate) {
  const user = await db.user.update({ where: { id: userId }, data });

  await redis.del(
    `v1:user:${userId}`,
    `v1:user:${userId}:profile`,
    `v1:user:${userId}:permissions`,
  );

  return user;
}

// Write-Through alternative (when read-after-write hotness justifies extra write cost):
// await redis.set(`v1:user:${userId}`, JSON.stringify(user), 'EX', 3600);
```

### Cache Stampede (Thundering Herd) & Singleflight Protection

When a hot cache key expires under high concurrency, hundreds of simultaneous misses can overwhelm the database:

- **In-process singleflight**: coalesce concurrent requests for the same key into one in-flight `Promise` per Node instance (`Map<string, Promise<T>>`, cleaned up in `finally`).
- **Distributed mutex / probabilistic early refresh**: across multiple replicas, combine jittered TTLs with a short-lived Redis `SET lock:{key} 1 EX 5 NX` lease (or serve slightly stale data while one worker refreshes).

### Cache Key Naming Convention

```text
{version}:{entity}:{id}              -> v1:user:123
{version}:{entity}:{id}:{field}      -> v1:user:123:profile
{version}:{entity}:list:{params}     -> v1:user:list:page=1&limit=20
{version}:{entity}:count:{filter}    -> v1:user:count:active=true
```

## Verification

Confirm `REDIS_URL` is validated on startup, every cached key carries an explicit TTL and `maxmemory` eviction policy (`allkeys-lru` / `volatile-lru`), write paths invalidate or update affected keys, and hot-key expiry under concurrent load does not spike database CPU.
