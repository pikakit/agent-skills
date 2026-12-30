---
title: "Deduplicate Per-Request Server Work with React.cache()"
summary: "Wrap per-request DB queries and auth lookups in React.cache() with primitive or stable arguments so multiple Server Components execute them once per request."
kind: code
impact: standard
tags:
  - nextjs
  - rsc
  - react-cache
  - deduplication
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "React cache() API Reference"
    url: "https://react.dev/reference/react/cache"
  - title: "Next.js Fetching Data Guide"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
---

# Deduplicate Per-Request Server Work with React.cache()

Next.js automatically memoizes identical `GET` `fetch()` calls within a single render pass, but ORM queries, SDK calls, and session verifications are not deduplicated automatically. Wrap them in `React.cache()` and pass primitive (or reference-stable) arguments because `React.cache()` compares arguments with `Object.is`.

## Incorrect

```ts
import { cache } from 'react'

// Inline object argument creates a new reference every call -> always misses cache
export const getUser = cache(async (params: { userId: string }) => {
  return db.user.findUnique({ where: { id: params.userId } })
})

// Both layout.tsx and page.tsx hit the database twice
await getUser({ userId: 'u_123' })
await getUser({ userId: 'u_123' })
```

## Correct

```ts
import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'

export const getUserById = cache(async (userId: string) => {
  return db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true },
  })
})

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get('session')?.value
  if (!token) return null
  const session = await verifySessionToken(token)
  return session ? getUserById(session.userId) : null
})
```

- `React.cache()` is strictly per-request; it never leaks data across users or requests.
- Use `'use cache'` + `cacheTag()` when data should be shared across requests; use `React.cache()` for request-scoped auth and DB deduplication.

## Verification

Enable ORM query logging in development and load a route where `generateMetadata`, `layout.tsx`, and `page.tsx` all call `getCurrentUser()`; confirm only one DB query executes per request.
