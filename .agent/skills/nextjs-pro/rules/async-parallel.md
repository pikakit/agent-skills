---
title: "Run Independent Async Operations with Promise.all()"
summary: "Execute independent server queries concurrently with Promise.all() or Promise.allSettled() instead of sequential await waterfalls."
kind: code
impact: high
tags:
  - nextjs
  - async
  - waterfalls
  - performance
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Fetching Data Guide (Parallel Data Fetching)"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
---

# Run Independent Async Operations with Promise.all()

Chaining `await` across independent database queries or API fetches adds every round-trip latency sequentially. Initiate independent promises together and resolve them with `Promise.all()` (or `Promise.allSettled()` when partial failure should degrade gracefully).

## Incorrect

```ts
export async function getProjectOverview(projectId: string) {
  // 3 sequential network/DB round trips
  const project = await fetchProject(projectId)
  const members = await fetchMembers(projectId)
  const billing = await fetchBillingStatus(projectId)
  return { project, members, billing }
}
```

## Correct

```ts
export async function getProjectOverview(projectId: string) {
  // All 3 queries execute concurrently
  const [project, members, billing] = await Promise.all([
    fetchProject(projectId),
    fetchMembers(projectId),
    fetchBillingStatus(projectId),
  ])
  return { project, members, billing }
}
```

- Use `Promise.allSettled()` when an auxiliary widget (such as recommendations or non-critical stats) may fail without aborting the entire page render.
- Always handle rejected promises cleanly; never leave floating promises detached from `Promise.all()` or `Promise.allSettled()`.

## Verification

Inspect server trace spans or DB query timestamps for the route and verify independent queries overlap in time, reducing total wall-clock latency from the sum of durations to the slowest single query.
