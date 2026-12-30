---
title: "Lazy-Load Heavy Client Widgets with next/dynamic"
summary: "Code-split heavy editors, charts, and maps with next/dynamic inside Client Components (with ssr: false only in 'use client' files) to keep initial route JS small."
kind: code
impact: high
tags:
  - nextjs
  - bundle
  - dynamic-import
  - code-splitting
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Lazy Loading Guide"
    url: "https://nextjs.org/docs/app/guides/lazy-loading"
---

# Lazy-Load Heavy Client Widgets with next/dynamic

Static imports of heavy interactive libraries (Monaco, Mapbox, rich-text editors, charting engines) block initial hydration for every visitor on the route. Split them with `next/dynamic` and provide a stable `loading` fallback. In Next.js 15+ App Router, `{ ssr: false }` is allowed only inside `'use client'` modules — calling it in a Server Component fails the build.

## Incorrect

```tsx
// app/editor/page.tsx (Server Component)
// 1) Static import ships Monaco in the initial route chunk, OR
// 2) Calling dynamic(..., { ssr: false }) directly in a Server Component fails build in Next.js 15+
import dynamic from 'next/dynamic'

const MonacoEditor = dynamic(
  () => import('@/components/monaco-editor').then(m => m.MonacoEditor),
  { ssr: false },
)
```

## Correct

```tsx
// components/code-panel.tsx
'use client'

import dynamic from 'next/dynamic'

const MonacoEditor = dynamic(
  () => import('./monaco-editor').then(m => m.MonacoEditor),
  {
    ssr: false,
    loading: () => <div className="h-96 animate-pulse rounded bg-muted" />,
  },
)

export function CodePanel({ initialCode }: { initialCode: string }) {
  return <MonacoEditor value={initialCode} />
}
```

- Keep `page.tsx` as a Server Component that renders `<CodePanel />`; place the `dynamic(..., { ssr: false })` wrapper inside the `'use client'` boundary.
- Match the `loading` skeleton height to the mounted widget to avoid Cumulative Layout Shift (CLS).

## Verification

Run `next build` and inspect the bundle output to confirm the heavy widget sits in an async chunk rather than the initial route entry chunk, with zero `ssr: false is not allowed in Server Components` errors.
