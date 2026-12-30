---
title: "Stream Slow Subtrees with Granular Suspense Boundaries"
summary: "Place <Suspense> around slow async Server Components or pass unawaited promises into React use() so static layout shells stream immediately."
kind: code
impact: high
tags:
  - nextjs
  - streaming
  - suspense
  - rsc
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Fetching Data and Streaming Guide"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
  - title: "React <Suspense> Reference"
    url: "https://react.dev/reference/react/Suspense"
  - title: "React use() Hook Reference"
    url: "https://react.dev/reference/react/use"
---

# Stream Slow Subtrees with Granular Suspense Boundaries

Awaiting slow data at the top of `page.tsx` blocks the entire HTML response (shell, navigation, hero, footer) until the slowest query completes. Wrap independent slow subtrees in `<Suspense>` boundaries — or kick off the promise in the Server Component and unwrap it with `use(promise)` inside a Client Component wrapped in `<Suspense>`.

## Incorrect

```tsx
export default async function AnalyticsPage() {
  // Blocks the entire page shell for 900ms while slow telemetry runs
  const metrics = await fetchSlowMetrics()

  return (
    <section>
      <h1>Workspace Analytics</h1>
      <MetricsGrid metrics={metrics} />
    </section>
  )
}
```

## Correct

```tsx
import { Suspense } from 'react'

async function MetricsSection() {
  const metrics = await fetchSlowMetrics()
  return <MetricsGrid metrics={metrics} />
}

export default function AnalyticsPage() {
  return (
    <section>
      <h1>Workspace Analytics</h1>
      <Suspense fallback={<MetricsSkeleton />}>
        <MetricsSection />
      </Suspense>
    </section>
  )
}
```

- When multiple Client Components need the same async payload, initiate `const metricsPromise = fetchSlowMetrics()` in the Server Component (without `await`), pass `metricsPromise` as a prop, and unwrap with `use(metricsPromise)` inside a shared `<Suspense>` boundary.
- Reserve top-level `await` for critical above-the-fold SEO content or data that determines `notFound()` / `redirect()` status codes.
- Size fallback skeletons to match final content dimensions to prevent CLS.

## Verification

Simulate a `600ms` delay in `fetchSlowMetrics()` and inspect the chunked HTML response (`curl -N` or DevTools Timeline) to confirm `<h1>Workspace Analytics</h1>` and `<MetricsSkeleton />` arrive before the metrics query resolves.
