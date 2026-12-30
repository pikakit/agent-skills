---
title: "Authenticate and Authorize Inside Every Server Action"
summary: "Verify session authentication and resource authorization before input validation in every 'use server' action, and return typed error objects instead of throwing raw Errors."
kind: code
impact: critical
tags:
  - nextjs
  - server-actions
  - authentication
  - authorization
  - security
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js Authentication Guide"
    url: "https://nextjs.org/docs/app/guides/authentication"
  - title: "Next.js Data Security Guide"
    url: "https://nextjs.org/docs/app/guides/data-security"
  - title: "Next.js Mutating Data Guide"
    url: "https://nextjs.org/docs/app/getting-started/mutating-data"
---

# Authenticate and Authorize Inside Every Server Action

Every `'use server'` function compiles into a publicly reachable `POST` endpoint. Never rely on `proxy.ts`, middleware, layout guards, or hidden UI buttons to protect mutations. Authenticate first, check authorization against the target resource, validate untrusted input with a schema, and return typed `{ ok, error }` results because Next.js strips thrown `Error` messages in production.

## Incorrect

```ts
'use server'

import { z } from 'zod'

const updateProfileSchema = z.object({
  userId: z.string().uuid(),
  name: z.string().min(1).max(100),
})

export async function updateProfile(rawInput: unknown) {
  // Wrong: validates untrusted payload before authenticating, leaks work/errors to unauthenticated callers
  const input = updateProfileSchema.parse(rawInput)
  const session = await verifySession()
  if (!session) {
    // Wrong: thrown Error message is stripped into a generic digest in production
    throw new Error('Unauthorized')
  }
  await db.user.update({ where: { id: input.userId }, data: { name: input.name } })
  return { success: true }
}
```

## Correct

```ts
'use server'

import { z } from 'zod'
import { verifySession } from '@/lib/dal'

const updateProfileSchema = z.object({
  userId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
})

type ActionResult =
  | { ok: true }
  | { ok: false; code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'INVALID_INPUT'; error: string }

export async function updateProfile(rawInput: unknown): Promise<ActionResult> {
  // 1. Authenticate BEFORE parsing untrusted input
  const session = await verifySession()
  if (!session) {
    return { ok: false, code: 'UNAUTHENTICATED', error: 'Sign in to update your profile.' }
  }

  // 2. Validate untrusted input safely without throwing
  const parsed = updateProfileSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { ok: false, code: 'INVALID_INPUT', error: 'Invalid profile details.' }
  }

  // 3. Enforce object-level authorization from session claims
  if (session.user.role !== 'admin' && session.user.id !== parsed.data.userId) {
    return { ok: false, code: 'FORBIDDEN', error: 'You cannot modify another user profile.' }
  }

  await db.user.update({
    where: { id: parsed.data.userId },
    data: { name: parsed.data.name },
  })
  return { ok: true }
}
```

- Derive actor identity (`session.user.id`, `session.tenantId`) from the verified server session rather than trusting client-supplied IDs.
- Reserve `throw` for unexpected server faults handled by `error.tsx`; return structured discriminated unions for expected auth, permission, and validation failures.

## Verification

Write integration tests calling the Server Action directly with: (1) no session + malformed input (must return `UNAUTHENTICATED` without running validation or DB writes), (2) a non-owner session (must return `FORBIDDEN`), and (3) valid owner input (must persist and return `{ ok: true }`).
