---
title: "Avoid Duplicate Serialization in RSC Props"
summary: "Avoid passing both an array/object and derived copies across the RSC boundary; send the canonical reference once and derive views in the Client Component."
kind: code
impact: standard
tags:
  - nextjs
  - rsc
  - serialization
  - payload
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Server and Client Components Guide"
    url: "https://nextjs.org/docs/app/getting-started/server-and-client-components"
---

# Avoid Duplicate Serialization in RSC Props

The React Flight serializer deduplicates identical object references, not structurally equal clones. Operations such as `.toSorted()`, `.filter()`, `.map()`, `.slice()`, or object spreads create fresh references that get serialized a second time in the RSC payload — especially costly for primitive arrays (`string[]`, `number[]`).

## Incorrect

```tsx
// Server Component serializes every username twice (2 distinct string[])
export default async function MembersPage() {
  const usernames = await fetchUsernames()
  return (
    <MemberDirectory
      usernames={usernames}
      sortedUsernames={usernames.toSorted()}
    />
  )
}
```

## Correct

```tsx
// Server Component sends the canonical list once
export default async function MembersPage() {
  const usernames = await fetchUsernames()
  return <MemberDirectory usernames={usernames} />
}

// Client Component derives sorted/filtered views locally
'use client'
import { useMemo } from 'react'

export function MemberDirectory({ usernames }: { usernames: readonly string[] }) {
  const sorted = useMemo(() => usernames.toSorted(), [usernames])
  return <ul>{sorted.map(name => <li key={name}>{name}</li>)}</ul>
}
```

- Exception: if the client never needs the raw collection (only a small pre-aggregated summary), compute and pass only the smaller derived result from the server.

## Verification

Compare the Flight payload size (`_rsc` network response or HTML `__next_f` payload) before and after removing redundant derived props and verify no duplicate data arrays are transmitted.
