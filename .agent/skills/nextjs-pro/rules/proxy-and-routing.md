---
title: "Use proxy.ts for Lightweight Routing, Not Sole Auth"
summary: "Adopt Next.js 16 proxy.ts (replacing middleware.ts) for optimistic redirects and headers only, and enforce real authentication/authorization in the Data Access Layer."
kind: reference
impact: high
tags:
  - nextjs
  - proxy
  - middleware
  - security
  - routing
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js proxy.ts File Convention"
    url: "https://nextjs.org/docs/app/api-reference/file-conventions/proxy"
  - title: "Next.js 16 Upgrade Guide"
    url: "https://nextjs.org/docs/app/guides/upgrading/version-16"
  - title: "Next.js Authentication Guide"
    url: "https://nextjs.org/docs/app/guides/authentication"
  - title: "Next.js Data Security Guide"
    url: "https://nextjs.org/docs/app/guides/data-security"
---

# Use proxy.ts for Lightweight Routing, Not Sole Auth

## Guidance

Next.js 16 introduces `proxy.ts` (exporting `proxy()` and `config.matcher`) on the Node.js runtime to replace the legacy `middleware.ts` naming and clarify its role as a network-boundary request router.

### Keep `proxy.ts` / `middleware.ts` Lightweight and Optimistic

- Limit `proxy.ts` to fast request routing: locale negotiation, A/B rewrites, CSP/security header injection, canonical URL redirects, and optimistic session-cookie presence checks that redirect unauthenticated browsers early.
- Scope `config.matcher` tightly to exclude static assets (`_next/static`, `_next/image`, `favicon.ico`, public files) so routing logic never runs on every asset request.
- Avoid heavy database queries, full ORM initialization, or slow third-party HTTP calls inside `proxy.ts`; it sits in front of every matched route.

```ts
// proxy.ts (Next.js 16; use middleware.ts on Next.js 14/15)
import { NextResponse, type NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  const hasSessionCookie = request.cookies.has('session')
  if (!hasSessionCookie && request.nextUrl.pathname.startsWith('/dashboard')) {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*'],
}
```

### Never Rely on Proxy/Middleware Alone for Security (CVE-2025-29927 Lesson)

- Historical middleware bypass vulnerabilities (such as CVE-2025-29927 via internal subrequest headers) proved that perimeter routing cannot be the sole authorization gate.
- Enforce cryptographic session verification and resource-level authorization inside your **Data Access Layer (DAL)**, every **Server Action**, and every **Route Handler** — right next to the data read or mutation.
- Keep `next` patched to a current security release, and treat `proxy.ts` as defense-in-depth UX routing rather than an authorization boundary.
