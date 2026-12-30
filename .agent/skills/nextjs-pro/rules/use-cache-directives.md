---
title: "Explicit Caching with 'use cache', cacheLife, and Tags"
summary: "Opt into Next.js 15/16 caching explicitly with 'use cache', cacheLife(), cacheTag(), and revalidateTag(tag, 'max') or updateTag() instead of unstable_cache or implicit fetch caching."
kind: code
impact: high
tags:
  - nextjs
  - caching
  - use-cache
  - revalidation
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js 'use cache' Directive Reference"
    url: "https://nextjs.org/docs/app/api-reference/directives/use-cache"
  - title: "Next.js cacheLife API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/cacheLife"
  - title: "Next.js revalidateTag API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/revalidateTag"
  - title: "Next.js updateTag API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/updateTag"
---

# Explicit Caching with 'use cache', cacheLife, and Tags

Next.js 15+ defaults `fetch` and `GET` Route Handlers to uncached, and Next.js 16 stabilizes Cache Components (`cacheComponents: true` in `next.config.ts`). Declare caching boundaries explicitly with `'use cache'`, attach lifetimes with `cacheLife()`, and tag entries with `cacheTag()` so invalidations are deterministic. Never rely on implicit Next.js 14 `fetch` caching or legacy `unstable_cache`.

## Incorrect

```tsx
import { unstable_cache } from 'next/cache'

// Legacy wrapper with manual key strings and implicit invalidation bugs
export const getCatalog = unstable_cache(
  async (category: string) => db.product.findMany({ where: { category } }),
  ['catalog'],
  { revalidate: 3600, tags: ['catalog'] },
)

// Server Action using deprecated single-argument revalidateTag without SWR profile
export async function saveProduct(input: ProductInput) {
  'use server'
  await db.product.create({ data: input })
  revalidateTag('catalog') // Stale behavior vs explicit SWR or read-your-own-writes
}
```

## Correct

```tsx
import { cacheLife, cacheTag, revalidateTag, updateTag } from 'next/cache'

// 1. Explicit cache boundary with lifetime profile + granular tag
export async function getCatalog(category: string) {
  'use cache'
  cacheLife('hours')
  cacheTag('catalog', `catalog:${category}`)
  return db.product.findMany({ where: { category } })
}

// 2. Read-your-own-writes inside a Server Action (immediate expiration)
export async function createProduct(category: string, data: ProductInput) {
  'use server'
  await db.product.create({ data })
  updateTag(`catalog:${category}`)
}

// 3. Background stale-while-revalidate refresh (Route Handlers / webhooks)
export async function handleCatalogWebhook(category: string) {
  revalidateTag(`catalog:${category}`, 'max')
}
```

- Pass arguments into `'use cache'` functions directly; Next.js derives cache keys from serialized arguments and closure bindings.
- Never call runtime request APIs (`cookies()`, `headers()`) directly inside `'use cache'`; read them outside and pass only safe, low-cardinality values as parameters.
- Use `updateTag()` inside Server Actions when the mutating user must see their write immediately; use `revalidateTag(tag, 'max')` for SWR background revalidation.
- For high-churn cross-request hot keys outside Cache Components (for example, ephemeral rate-limit or session metadata), use a bounded external store (Redis) or bounded in-process LRU with explicit TTL.

## Verification

Confirm `cacheComponents: true` (Next.js 16) or `experimental.useCache` (Next.js 15) in `next.config.*`, run `next build`, and verify cache hits plus post-mutation freshness after calling `updateTag()` or `revalidateTag(tag, 'max')`.
