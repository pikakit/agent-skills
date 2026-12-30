---
title: "tRPC Principles"
kind: decision
impact: standard
tags: [api, trpc, trpc-v11, typescript, tanstack-query, rsc]
applies_to: [api-architect]
last_reviewed: "2026-12-30"
sources:
  - title: tRPC v11 TanStack React Query Setup
    url: https://trpc.io/docs/client/tanstack-react-query/setup
---

# tRPC v11 Principles

> End-to-end TypeScript RPC via `@trpc/server` v11 and `@trpc/tanstack-react-query` (`queryOptions` + Next.js App Router RSC hydration).

## Decision

Use tRPC v11 only when client and server share TypeScript contracts, release coordination, and a compatible trust boundary. Standardize React clients on **`@trpc/tanstack-react-query`** (`queryOptions` / `mutationOptions`) rather than legacy tRPC v10 `@trpc/next` or `@trpc/react-query` hooks. Keep domain logic and authorization independent from router types.

## Use When

- Building internal apps, BFFs, or TypeScript monorepos where end-to-end type inference eliminates client SDK codegen overhead.
- Sharing a unified release cadence with runtime schema validation (`zod` / `valibot` / `arktype`) on every procedure input.

## Avoid When

- Exposing public multi-language APIs or third-party webhooks (use REST + OpenAPI 3.1).
- Serving independently versioned mobile/external clients that require strict wire-compatibility windows.

### Server Router Definition (`@trpc/server` v11)

```typescript
// server/trpc.ts
import { initTRPC, TRPCError } from '@trpc/server';
import { z } from 'zod';

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session?.userId) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx: { ...ctx, userId: ctx.session.userId } });
});
```

```typescript
// server/routers/user.ts
export const userRouter = router({
  getById: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ input, ctx }) => {
      const user = await ctx.db.user.findUnique({ where: { id: input.id } });
      if (!user) throw new TRPCError({ code: 'NOT_FOUND' });
      return user;
    }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(100), email: z.string().email() }))
    .mutation(async ({ input, ctx }) => ctx.db.user.create({ data: input })),
});
```

### Client Usage (`@trpc/tanstack-react-query` v11)

tRPC v11 integrates directly with native TanStack Query v5 hooks via `.queryOptions()` and `.mutationOptions()`:

```tsx
'use client';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';

export function UserProfile({ id }: { id: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: user } = useSuspenseQuery(trpc.user.getById.queryOptions({ id }));
  const createUser = useMutation(
    trpc.user.create.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.user.pathKey() }),
    }),
  );

  return (
    <div>
      <h1>{user.name}</h1>
      <button type="button" onClick={() => createUser.mutate({ name: 'Ada', email: 'ada@example.com' })}>
        Add
      </button>
    </div>
  );
}
```

### Next.js App Router RSC Prefetch & Hydration (tRPC v11)

```tsx
// app/users/[id]/page.tsx (React Server Component)
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { getQueryClient, trpc } from '@/trpc/server'; // built with createTRPCOptionsProxy
import { UserProfile } from './UserProfile';

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.user.getById.queryOptions({ id }));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <UserProfile id={id} />
    </HydrationBoundary>
  );
}
```

### Anti-Patterns

| Don't | Do |
|-------|----|
| Use legacy v10 `@trpc/next` or `trpc.*.useQuery` in new apps | Use `@trpc/tanstack-react-query` (`queryOptions` + native TanStack hooks) |
| Expose tRPC directly as a public multi-language API | Use REST + OpenAPI 3.1 for external consumers |
| Skip runtime input schemas because TypeScript types exist | Validate every input with Zod/Standard Schema |
| Couple domain authorization solely to UI/router visibility | Enforce ownership and tenant checks in middleware/services |

## Trade-offs

End-to-end TypeScript inference removes duplicated DTOs and codegen steps, but couples client and server release lifecycles and relies on TypeScript compiler performance in large monorepos.

## Verification

Test runtime input validation with malformed payloads, authorization checks (`UNAUTHORIZED`/`FORBIDDEN`), `TRPCError` mapping, RSC prefetch + hydration round-trips, and client builds against the exported `AppRouter` type.

## Related

| File | When to Read |
|------|-------------|
| [api-style.md](api-style.md) | REST vs GraphQL vs tRPC style decision |
| [auth.md](auth.md) | Auth middleware and trust boundaries |
| [SKILL.md](../SKILL.md) | Full API architecture decision framework |
