---
title: "Minimize Serialization at RSC Boundaries"
summary: "Pass narrow plain DTOs instead of raw ORM records across Server-to-Client component boundaries to protect secrets and keep RSC HTML payloads small."
kind: code
impact: high
tags:
  - nextjs
  - rsc
  - serialization
  - security
  - props
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Server and Client Components Guide"
    url: "https://nextjs.org/docs/app/getting-started/server-and-client-components"
  - title: "Next.js Data Security Guide"
    url: "https://nextjs.org/docs/app/guides/data-security"
---

# Minimize Serialization at RSC Boundaries

Every prop passed from a Server Component to a `'use client'` component is serialized into the Flight payload embedded in HTML and client navigations. Passing raw ORM entities bloats page weight and risks leaking private columns (`passwordHash`, internal flags, PII) into public browser source.

## Incorrect

```tsx
// app/account/page.tsx (Server Component)
export default async function AccountPage() {
  const user = await db.user.findUnique({ where: { id: session.userId } })
  // Serializes all 40+ columns including passwordHash, billingTokens, internalNotes
  return <ProfileCard user={user} />
}
```

## Correct

```tsx
// lib/dal/user.ts
import 'server-only'

export async function getPublicProfile(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, displayName: true, avatarUrl: true },
  })
  if (!user) return null
  return { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl }
}

// app/account/page.tsx (Server Component)
export default async function AccountPage() {
  const profile = await getPublicProfile(session.userId)
  if (!profile) return null
  return <ProfileCard displayName={profile.displayName} avatarUrl={profile.avatarUrl} />
}
```

- Mark server-only data loaders with `import 'server-only'` so accidental imports from `'use client'` fail at build time.
- Select only needed columns at the database query layer and project explicit plain DTO objects before crossing into Client Components.

## Verification

Inspect the rendered HTML/RSC Flight payload in DevTools or `curl` to confirm no unrendered database fields, tokens, or ORM metadata appear in serialized `__next_f` chunks.
