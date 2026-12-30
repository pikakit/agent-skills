---
title: "Prevent Hydration Mismatch Without Theme Flicker"
summary: "Render SSR-consistent preferences from cookies or use a CSP-safe beforeInteractive bootstrap instead of reading localStorage during render or flashing inside useEffect."
kind: code
impact: high
tags:
  - nextjs
  - ssr
  - hydration
  - csp
  - theme
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js React Hydration Error Reference"
    url: "https://nextjs.org/docs/messages/react-hydration-error"
  - title: "Next.js Content Security Policy Guide"
    url: "https://nextjs.org/docs/app/guides/content-security-policy"
---

# Prevent Hydration Mismatch Without Theme Flicker

Reading `localStorage` during render crashes SSR, while applying preferences only inside `useEffect` causes a visible light-to-dark flash (FOUC). Persist visual preferences in a cookie read on the server, or use a minimal, CSP-compliant `beforeInteractive` bootstrap script for browser-only storage. Never store auth or authorization state in this pattern.

## Incorrect

```tsx
'use client'
import { useEffect, useState } from 'react'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Renders 'light' on SSR and initial hydration, then flashes to 'dark' after mount
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const stored = localStorage.getItem('theme')
    if (stored === 'dark') setTheme('dark')
  }, [])

  return <div data-theme={theme}>{children}</div>
}
```

## Correct

```tsx
// app/layout.tsx (Server Component)
import { cookies } from 'next/headers'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieTheme = (await cookies()).get('theme')?.value
  const theme = cookieTheme === 'dark' ? 'dark' : 'light'

  return (
    <html lang="en" data-theme={theme}>
      <body>{children}</body>
    </html>
  )
}
```

- When the route must remain statically cached (no `cookies()` call on the server), place a tiny audited script in `public/theme-init.js`, load it in `app/layout.tsx` via `next/script` with `strategy="beforeInteractive"`, and add `suppressHydrationWarning` only to `<html>`.
- Never weaken Content Security Policy with `'unsafe-inline'` for theme scripts; use a same-origin static file under `script-src 'self'` or pass a per-request CSP nonce.

## Verification

Test a production build (`next build && next start`) with dark theme selected and confirm zero hydration warnings in the console, zero initial flash on hard reload, and zero CSP violations.
