---
title: "Await Async Request APIs in Next.js 15+"
summary: "Always await params, searchParams, cookies(), headers(), and draftMode() in Next.js 15/16 App Router components, layouts, metadata, and route handlers."
kind: code
impact: critical
tags:
  - nextjs
  - app-router
  - async-apis
  - migration
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js 15 Upgrade Guide (Async Request APIs)"
    url: "https://nextjs.org/docs/app/guides/upgrading/version-15"
  - title: "Next.js cookies() API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/cookies"
  - title: "Next.js headers() API Reference"
    url: "https://nextjs.org/docs/app/api-reference/functions/headers"
  - title: "Next.js page.js File Convention"
    url: "https://nextjs.org/docs/app/api-reference/file-conventions/page"
---

# Await Async Request APIs in Next.js 15+

In Next.js 15+, request-scoped data (`params`, `searchParams`, `cookies()`, `headers()`, `draftMode()`) is asynchronous, and Next.js 16 removes synchronous compatibility shims entirely. Synchronous property access breaks builds, type-checking, and runtime execution.

## Incorrect

```tsx
import { cookies, headers } from 'next/headers'

// Synchronous access throws in Next.js 16 and fails strict Next.js 15+ types
export default function ProductPage({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { sort?: string }
}) {
  const token = cookies().get('session')?.value
  const locale = headers().get('accept-language')
  return <ProductView slug={params.slug} sort={searchParams.sort} locale={locale} hasSession={Boolean(token)} />
}
```

## Correct

```tsx
import { cookies, headers } from 'next/headers'

type PageProps = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string }>
}

export default async function ProductPage({ params, searchParams }: PageProps) {
  const [{ slug }, { sort }, cookieStore, headerList] = await Promise.all([
    params,
    searchParams,
    cookies(),
    headers(),
  ])

  const hasSession = Boolean(cookieStore.get('session')?.value)
  const locale = headerList.get('accept-language') ?? 'en'

  return <ProductView slug={slug} sort={sort} locale={locale} hasSession={hasSession} />
}
```

- In Client Components that receive `params` or `searchParams` props from a page, unwrap them with React's `use(params)` or read via `useParams()` / `useSearchParams()`.
- In Route Handlers (`GET(request, { params })`), type `params` as `Promise<...>` and `await params` before reading route segments.
- In `generateMetadata({ params, searchParams })`, `await` both props before returning metadata.
- Calling `cookies()`, `headers()`, or reading `searchParams` opts the route into dynamic rendering; isolate dynamic reads inside `<Suspense>` boundaries when static shells are desired.

## Verification

Run `npm exec --no -- next typegen` (if available) and `npm exec --no -- tsc --noEmit` to confirm `PageProps`/`RouteContext` match `Promise<...>` signatures, then run `npm exec --no -- next build` and verify dynamic routes render without runtime async-API warnings or errors.
