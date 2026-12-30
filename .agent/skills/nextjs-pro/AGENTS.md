# Nextjs Pro Agent Rules

> Generated from 20 source rules for nextjs-pro v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | code | [Eliminate Waterfall Chains in Route Handlers](rules/async-api-routes.md) | Start independent promises immediately in Next.js Route Handlers and Server Actions and join partially dependent chains with standard Promise.all(). |
| high | code | [Run Independent Async Operations with Promise.all()](rules/async-parallel.md) | Execute independent server queries concurrently with Promise.all() or Promise.allSettled() instead of sequential await waterfalls. |
| critical | code | [Await Async Request APIs in Next.js 15+](rules/async-request-apis.md) | Always await params, searchParams, cookies(), headers(), and draftMode() in Next.js 15/16 App Router components, layouts, metadata, and route handlers. |
| high | code | [Stream Slow Subtrees with Granular Suspense Boundaries](rules/async-suspense-boundaries.md) | Place <Suspense> around slow async Server Components or pass unawaited promises into React use() so static layout shells stream immediately. |
| critical | code | [Eliminate Heavy Barrel File Imports](rules/bundle-barrel-imports.md) | Import directly from source modules or enable experimental.optimizePackageImports in next.config to prevent giant icon/UI barrels from bloating cold starts and builds. |
| high | code | [Lazy-Load Heavy Client Widgets with next/dynamic](rules/bundle-dynamic-imports.md) | Code-split heavy editors, charts, and maps with next/dynamic inside Client Components (with ssr: false only in 'use client' files) to keep initial route JS small. |
| high | reference | [Use proxy.ts for Lightweight Routing, Not Sole Auth](rules/proxy-and-routing.md) | Adopt Next.js 16 proxy.ts (replacing middleware.ts) for optimistic redirects and headers only, and enforce real authentication/authorization in the Data Access Layer. |
| high | code | [Prevent Hydration Mismatch Without Theme Flicker](rules/rendering-hydration-no-flicker.md) | Render SSR-consistent preferences from cookies or use a CSP-safe beforeInteractive bootstrap instead of reading localStorage during render or flashing inside useEffect. |
| critical | code | [Authenticate and Authorize Inside Every Server Action](rules/server-auth-actions.md) | Verify session authentication and resource authorization before input validation in every 'use server' action, and return typed error objects instead of throwing raw Errors. |
| critical | code | [Parallelize RSC Data Fetching with Component Composition](rules/server-parallel-fetching.md) | Split independent async Server Components into siblings or pass children props so React fetches their data concurrently instead of cascading sequentially. |
| high | code | [Minimize Serialization at RSC Boundaries](rules/server-serialization.md) | Pass narrow plain DTOs instead of raw ORM records across Server-to-Client component boundaries to protect secrets and keep RSC HTML payloads small. |
| high | code | [Explicit Caching with 'use cache', cacheLife, and Tags](rules/use-cache-directives.md) | Opt into Next.js 15/16 caching explicitly with 'use cache', cacheLife(), cacheTag(), and revalidateTag(tag, 'max') or updateTag() instead of unstable_cache or implicit fetch caching. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | code | [Defer Await Into Conditional Branches](rules/async-defer-await.md) | Move await statements inside the branch that uses the fetched value so early returns and rejected guards skip unnecessary server work. |
| standard | code | [Defer Non-Critical Third-Party Scripts and Widgets](rules/bundle-defer-third-party.md) | Load analytics, chat widgets, and tracking scripts via next/script (afterInteractive or lazyOnload) or deferred client boundaries so they never block LCP or hydration. |
| standard | code | [Deduplicate Client Fetching with SWR Instead of Raw useEffect](rules/client-swr-dedup.md) | Prefer Server Components for initial reads; when client polling or live refetching is required, use SWR (or TanStack Query) instead of raw useEffect fetch calls. |
| standard | reference | [Preserve Hidden Subtree State with React 19.2+ Activity](rules/rendering-activity.md) | On React 19.2+ / Next.js 16+, use <Activity mode='visible' \| 'hidden'> to preserve DOM and client state across frequent tab or panel toggles without unmounting. |
| standard | code | [Scope suppressHydrationWarning Strictly to Expected Leaf Diffs](rules/rendering-hydration-suppress-warning.md) | Apply suppressHydrationWarning only on single leaf elements whose text legitimately differs between server and browser (such as locale timestamps), never on containers. |
| standard | code | [Schedule Post-Response Work with after()](rules/server-after-nonblocking.md) | Offload non-critical audit logging, analytics, and telemetry with next/server after() so mutations return immediately while serverless runtimes still wait for completion. |
| standard | code | [Deduplicate Per-Request Server Work with React.cache()](rules/server-cache-react.md) | Wrap per-request DB queries and auth lookups in React.cache() with primitive or stable arguments so multiple Server Components execute them once per request. |
| standard | code | [Avoid Duplicate Serialization in RSC Props](rules/server-dedup-props.md) | Avoid passing both an array/object and derived copies across the RSC boundary; send the canonical reference once and derive views in the Client Component. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
