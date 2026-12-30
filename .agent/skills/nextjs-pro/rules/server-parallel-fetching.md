---
title: "Parallelize RSC Data Fetching with Component Composition"
summary: "Split independent async Server Components into siblings or pass children props so React fetches their data concurrently instead of cascading sequentially."
kind: code
impact: critical
tags:
  - nextjs
  - rsc
  - parallel-fetching
  - waterfalls
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Fetching Data Guide"
    url: "https://nextjs.org/docs/app/getting-started/fetching-data"
---

# Parallelize RSC Data Fetching with Component Composition

An `async` parent Server Component must resolve its `await` calls before React begins rendering its returned child Server Components. Hoisting independent data fetches into sibling async Server Components (or passing children through a wrapper) lets React execute them in parallel.

## Incorrect

```tsx
export default async function DashboardPage() {
  // Sidebar does not start fetching until fetchHeader() resolves
  const header = await fetchHeader()
  return (
    <main>
      <header>{header.title}</header>
      <Sidebar />
    </main>
  )
}

async function Sidebar() {
  const items = await fetchSidebarItems()
  return <nav>{items.map(item => <a key={item.id} href={item.href}>{item.label}</a>)}</nav>
}
```

## Correct

```tsx
async function Header() {
  const header = await fetchHeader()
  return <header>{header.title}</header>
}

async function Sidebar() {
  const items = await fetchSidebarItems()
  return <nav>{items.map(item => <a key={item.id} href={item.href}>{item.label}</a>)}</nav>
}

export default function DashboardPage() {
  // Header and Sidebar render and fetch concurrently
  return (
    <main>
      <Header />
      <Sidebar />
    </main>
  )
}
```

- When a shared shell component needs its own fetch, accept `children: React.ReactNode` so the parent constructs `<Shell><Sidebar /></Shell>` and both subtrees fetch concurrently.
- Wrap slower sibling subtrees in `<Suspense>` so fast siblings stream immediately.

## Verification

Measure server render timing with server logs or OpenTelemetry spans and verify `fetchHeader` and `fetchSidebarItems` start timestamps overlap rather than running sequentially.
