---
title: "Defer Await Into Conditional Branches"
summary: "Move await statements inside the branch that uses the fetched value so early returns and rejected guards skip unnecessary server work."
kind: code
impact: standard
tags:
  - nextjs
  - async
  - early-return
  - performance
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Fetching Data Guide"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
---

# Defer Await Into Conditional Branches

Fetching expensive server data before checking fast preconditions or early-exit guards wastes database connections and adds latency to paths that never consume the data. Defer `await` until the branch that actually needs the result.

## Incorrect

```ts
export async function exportReport(reportId: string, format: string) {
  // Always queries heavy rows even when format is unsupported or report is missing
  const rows = await fetchReportRows(reportId)
  const meta = await getReportMeta(reportId)

  if (!meta) return { ok: false, error: 'Report not found' } as const
  if (format !== 'csv' && format !== 'json') return { ok: false, error: 'Unsupported format' } as const

  return { ok: true, payload: formatRows(rows, format) } as const
}
```

## Correct

```ts
export async function exportReport(reportId: string, format: string) {
  // 1. Cheap synchronous validation first
  if (format !== 'csv' && format !== 'json') {
    return { ok: false, error: 'Unsupported format' } as const
  }

  // 2. Cheap metadata existence check before expensive row scan
  const meta = await getReportMeta(reportId)
  if (!meta) return { ok: false, error: 'Report not found' } as const

  // 3. Heavy fetch runs only when guaranteed to be used
  const rows = await fetchReportRows(reportId)
  return { ok: true, payload: formatRows(rows, format) } as const
}
```

- When all queries are guaranteed to run on the hot path with no early exit, parallelize them with `Promise.all()` instead of deferring sequentially.

## Verification

Add unit tests for early-return branches (invalid parameters, missing record) and assert the expensive fetcher mock has call count `0`.
