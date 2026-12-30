---
title: "Defer Non-Critical Third-Party Scripts and Widgets"
summary: "Load analytics, chat widgets, and tracking scripts via next/script (afterInteractive or lazyOnload) or deferred client boundaries so they never block LCP or hydration."
kind: code
impact: standard
tags:
  - nextjs
  - bundle
  - third-party
  - scripts
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Script Optimization Guide"
    url: "https://nextjs.org/docs/app/guides/scripts"
  - title: "Next.js Lazy Loading Guide"
    url: "https://nextjs.org/docs/app/guides/lazy-loading"
---

# Defer Non-Critical Third-Party Scripts and Widgets

Third-party analytics, session replay, and support chat SDKs should never compete with initial HTML parsing or React hydration. Use `next/script` with `strategy="afterInteractive"` or `strategy="lazyOnload"`, or lazy-load React SDK wrappers inside a `'use client'` dynamic wrapper.

## Incorrect

```tsx
// app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Synchronous external script blocks HTML parsing and LCP */}
        <script src="https://cdn.example-analytics.com/tracker.js" />
      </head>
      <body>{children}</body>
    </html>
  )
}
```

## Correct

```tsx
// app/layout.tsx
import Script from 'next/script'
import { DeferredAnalytics } from '@/components/deferred-analytics'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://cdn.example-analytics.com/tracker.js"
          strategy="lazyOnload"
        />
        <DeferredAnalytics />
      </body>
    </html>
  )
}
```

- Reserve `strategy="beforeInteractive"` strictly for critical pre-hydration scripts (such as consent/CSP-safe theme bootstraps); default non-critical telemetry to `afterInteractive` or `lazyOnload`.
- For React-based SDK components, wrap them with `next/dynamic(..., { ssr: false })` inside a small `'use client'` component (`DeferredAnalytics`).

## Verification

Inspect the Network waterfall in DevTools (throttled 4G) to verify third-party script requests fire after initial hydration and do not block First Contentful Paint or Largest Contentful Paint.
