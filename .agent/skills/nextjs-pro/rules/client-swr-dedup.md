---
title: "Deduplicate Client Fetching with SWR Instead of Raw useEffect"
summary: "Prefer Server Components for initial reads; when client polling or live refetching is required, use SWR (or TanStack Query) instead of raw useEffect fetch calls."
kind: code
impact: standard
tags:
  - nextjs
  - client-fetching
  - swr
  - deduplication
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Fetching Data Guide (Client Components)"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
  - title: "SWR Getting Started Documentation"
    url: "https://swr.vercel.app/docs/getting-started"
---

# Deduplicate Client Fetching with SWR Instead of Raw useEffect

In Next.js App Router, fetch initial page data in Server Components whenever possible. When interactive Client Components must poll, paginate dynamically, or share live data across sibling widgets, use SWR (or TanStack Query) instead of ad-hoc `useEffect` + `fetch`, which triggers duplicate requests, lacks abort/race protection, and skips cache revalidation.

## Incorrect

```tsx
'use client'
import { useEffect, useState } from 'react'

export function NotificationBadge() {
  const [count, setCount] = useState(0)

  // Duplicates requests per mounted instance, no race-condition guard, no revalidation
  useEffect(() => {
    fetch('/api/notifications/unread')
      .then(res => res.json())
      .then(data => setCount(data.count))
  }, [])

  return <span>{count}</span>
}
```

## Correct

```tsx
'use client'
import useSWR from 'swr'

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<{ count: number }>
}

export function NotificationBadge() {
  // Deduplicates concurrent mounts, handles focus revalidation and error states
  const { data, error } = useSWR('/api/notifications/unread', fetcher, {
    refreshInterval: 30_000,
  })

  if (error) return null
  return <span>{data?.count ?? 0}</span>
}
```

- Seed client caches from Server Components (`fallbackData` or `<SWRConfig value={{ fallback }}>`) to avoid post-hydration client waterfalls on initial load.
- Use `useSWRMutation` (from `swr/mutation`) or Server Actions for explicit user-triggered mutations rather than mutating inside `useEffect`.

## Verification

Mount two `<NotificationBadge />` instances simultaneously in the same view and confirm DevTools Network shows only one `GET /api/notifications/unread` request per deduplication window.
