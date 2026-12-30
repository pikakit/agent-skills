---
name: nextjs-pro
description: Production Next.js App Router architecture for rendering, data access, caching, routing, and deployment boundaries. Not for plain React or CSS-only work.
metadata:
  id: nextjs-pro
  schema_version: 2.0.0
  type: hybrid
  category: frontend
  risk_tier: high
  version: 4.0.0
  author: pikakit
  triggers: [Next.js,App Router,route handler,Server Component,Next.js caching]
  negative_triggers: [framework-neutral React component,CSS-only styling,native mobile application]
  coordinates_with: [react-pro,typescript-expert,tailwind-kit,vercel-deploy,security-scanner]
  capabilities: [select rendering and caching boundaries,review route and data-access code,diagnose hydration and bundle issues]
  entrypoints:
    nextjs-audit: {script: .agent/skills/nextjs-pro/scripts/nextjs_audit.ts,network: false,read_only: true,args_template: [--root,"{project}",--format,json]}
  platforms: [node,web]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# Next.js Pro

Architect Next.js 15/16 App Router apps around RSC-first boundaries, async request APIs, explicit `'use cache'` boundaries, waterfall-free parallel loading, lean client bundles, and authenticated Server Actions.

## Core Architecture

1. **Version & Runtime Gate**: Inspect `package.json` (`next` 14 vs 15 vs 16) and `app/` vs `pages/`. Next.js 15+ defaults `fetch`/`GET` handlers to uncached and makes `params`, `searchParams`, `cookies()`, `headers()`, and `draftMode()` asynchronous; Next.js 16 stabilizes `'use cache'` (`cacheComponents: true`) and replaces `middleware.ts` with `proxy.ts`.
2. **RSC-First & Security Boundaries**: Keep pages, layouts, and loaders as Server Components (`import 'server-only'`); push `'use client'` strictly to interactive leaf islands and pass narrow plain DTOs. Treat `proxy.ts`/middleware as lightweight optimistic routing only — enforce real auth and resource authorization inside the Data Access Layer and every Server Action.
3. **Explicit Caching & Waterfall Elimination**: Opt into caching with `'use cache'`, `cacheLife()`, `cacheTag()`, and `updateTag()` / `revalidateTag(tag, 'max')`. Deduplicate per-request DB/auth calls with `React.cache()`, parallelize independent queries with `Promise.all()` or sibling RSCs, stream slow subtrees with `<Suspense>`, and offload logging to `after()`.
4. **Bundle & Hydration Hygiene**: Avoid heavy barrel imports (direct paths or `optimizePackageImports`), code-split heavy client widgets via `next/dynamic` inside Client Components, defer third-party scripts with `next/script`, and prevent theme FOUC with cookie-backed SSR or CSP-safe `beforeInteractive` scripts.

## Workflow

1. Confirm Next.js version, React version (check React 19.2+ before using `<Activity>`), router, and caching config.
2. Audit async request APIs, Server Action auth order, RSC serialization DTOs, and sequential `await` chains.
3. Trim barrel/bundle bloat, resolve hydration warnings, and verify with `tsc --noEmit` and `next build`.

## LLM Red Flags

- Synchronous access to `params`, `searchParams`, `cookies()`, or `headers()` in Next.js 15/16.
- Relying on `middleware.ts`/`proxy.ts` alone for auth, or throwing raw `Error` from Server Actions.
- Calling `next/dynamic(..., { ssr: false })` inside a Server Component, or putting `'use client'` on root `page.tsx`.
- Serializing full ORM models across RSC boundaries or shipping legacy `unstable_cache` on Next.js 16.

## Resource Map (20 Rules)

Load only the category matching the active bottleneck; compiled summary in [AGENTS.md](AGENTS.md).

| Category (Count) | Rules |
|---|---|
| **1. Next.js 15/16 Core (3)** | [async-request-apis](rules/async-request-apis.md), [use-cache-directives](rules/use-cache-directives.md), [proxy-and-routing](rules/proxy-and-routing.md) |
| **2. Server & Data Access (6)** | [server-auth-actions](rules/server-auth-actions.md), [server-parallel-fetching](rules/server-parallel-fetching.md), [server-serialization](rules/server-serialization.md), [server-cache-react](rules/server-cache-react.md), [server-dedup-props](rules/server-dedup-props.md), [server-after-nonblocking](rules/server-after-nonblocking.md) |
| **3. Async & Streaming (4)** | [async-suspense-boundaries](rules/async-suspense-boundaries.md), [async-parallel](rules/async-parallel.md), [async-api-routes](rules/async-api-routes.md), [async-defer-await](rules/async-defer-await.md) |
| **4. Bundle Optimization (3)** | [bundle-barrel-imports](rules/bundle-barrel-imports.md), [bundle-dynamic-imports](rules/bundle-dynamic-imports.md), [bundle-defer-third-party](rules/bundle-defer-third-party.md) |
| **5. Hydration & Client (4)** | [rendering-hydration-no-flicker](rules/rendering-hydration-no-flicker.md), [rendering-hydration-suppress-warning](rules/rendering-hydration-suppress-warning.md), [rendering-activity](rules/rendering-activity.md), [client-swr-dedup](rules/client-swr-dedup.md) |

## CLI

```bash
# Offline static Next.js audit (root layout RSC boundary, Server Action auth, Next 15+ async APIs, bundle/image hygiene)
node --import tsx .agent/skills/nextjs-pro/scripts/nextjs_audit.ts [targetDir] [--root <dir>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [nextjs]` in text mode), `1` errors found, `2` invalid flags or runtime error.

## Boundaries

- Route framework-neutral React hooks/re-renders/testing to `react-pro`, strict TypeScript to `typescript-expert`, Tailwind CSS to `tailwind-kit`, platform deploys to `vercel-deploy`, and deep security reviews to `security-scanner`.
