---
title: "Eliminate Waterfall Chains in Route Handlers"
summary: "Start independent promises immediately in Next.js Route Handlers and Server Actions and join partially dependent chains with standard Promise.all()."
kind: code
impact: high
tags:
  - nextjs
  - route-handlers
  - waterfalls
  - parallelization
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js route.js File Convention"
    url: "https://nextjs.org/docs/app/api-reference/file-conventions/route"
  - title: "Next.js Fetching Data Guide"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
---

# Eliminate Waterfall Chains in Route Handlers

In Route Handlers (`route.ts`) and Server Actions, kick off non-sensitive, independent lookups immediately before awaiting earlier steps, and express partial dependencies cleanly with standard `Promise.all()` chains — no third-party orchestrator library required.

## Incorrect

```ts
export async function GET() {
  const session = await verifySession()
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  // Waterfall: featureFlags waits for profile even though it does not need profile
  const profile = await fetchProfile(session.userId)
  const featureFlags = await fetchOrgFlags(session.orgId)
  const notifications = await fetchNotifications(profile.inboxId)

  return Response.json({ profile, featureFlags, notifications })
}
```

## Correct

```ts
export async function GET() {
  // Always gate authentication before running tenant/user queries
  const session = await verifySession()
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  // Kick off independent branches immediately, chain dependent lookup onto its prerequisite
  const profilePromise = fetchProfile(session.userId)
  const flagsPromise = fetchOrgFlags(session.orgId)
  const notificationsPromise = profilePromise.then(p => fetchNotifications(p.inboxId))

  const [profile, featureFlags, notifications] = await Promise.all([
    profilePromise,
    flagsPromise,
    notificationsPromise,
  ])

  return Response.json({ profile, featureFlags, notifications })
}
```

- Always complete authentication (`verifySession()`) before kicking off private user or tenant data fetches so unauthenticated requests never trigger unauthorized database reads.
- Attach `.catch()` or await every started promise inside `Promise.all()` so an early rejection never surfaces as an unhandled promise rejection.

## Verification

Write a Route Handler timing test with mocked latencies (`profile: 100ms`, `flags: 150ms`, `notifications: 100ms`) and verify total response time stays near `200ms` (max chain) rather than `350ms` (sequential sum), and that unauthenticated calls return `401` without invoking downstream fetchers.
