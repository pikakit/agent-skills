---
title: "Schedule Post-Response Work with after()"
summary: "Offload non-critical audit logging, analytics, and telemetry with next/server after() so mutations return immediately while serverless runtimes still wait for completion."
kind: code
impact: standard
tags:
  - nextjs
  - after
  - logging
  - performance
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js after() API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/after"
---

# Schedule Post-Response Work with after()

In Route Handlers, Server Actions, and Server Components, `after()` from `next/server` runs non-blocking side effects after the response finishes streaming while extending the serverless/function lifecycle until the callback settles — avoiding both response latency and dropped fire-and-forget promises.

## Incorrect

```ts
export async function POST(request: Request) {
  const payload = await request.json()
  await saveOrder(payload)

  // Blocks client response on slow analytics/audit I/O
  await recordAuditLog({
    userAgent: request.headers.get('user-agent') ?? 'unknown',
    orderId: payload.id,
  })

  return Response.json({ ok: true })
}
```

## Correct

```ts
import { after } from 'next/server'
import { headers } from 'next/headers'

export async function POST(request: Request) {
  const payload = await request.json()
  await saveOrder(payload)

  after(async () => {
    const userAgent = (await headers()).get('user-agent') ?? 'unknown'
    // Always await async work inside after() so the runtime tracks completion
    await recordAuditLog({ userAgent, orderId: payload.id })
  })

  return Response.json({ ok: true })
}
```

- Always `await` (or return) promises inside `after()`; unawaited promises may be terminated prematurely.
- Remember `after()` executes even when the route throws, redirects, or calls `notFound()`; guard side effects if they should run only after a successful commit.
- Note that `after()` cannot mutate response headers or cookies after the response starts.

## Verification

Benchmark the endpoint response time with an intentionally delayed audit logger (`200ms`) and verify the HTTP response returns immediately while the audit record still completes reliably.
