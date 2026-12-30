---
title: "Enforce Sound Type Narrowing, NoInfer, and Branded Primitives"
summary: "Replace unsafe casts and unsound type predicates with satisfies, NoInfer<T>, branded domain types, exhaustive never checks, and explicit in/out variance annotations."
kind: code
impact: high
tags:
  - typescript
  - narrowing
  - soundness
  - branded-types
  - no-infer
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "TypeScript Handbook: Narrowing"
    url: "https://www.typescriptlang.org/docs/handbook/2/narrowing.html"
  - title: "TypeScript 5.4 Release Notes (NoInfer Utility Type)"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html"
  - title: "TypeScript Handbook: Generics (Variance Annotations)"
    url: "https://www.typescriptlang.org/docs/handbook/2/generics.html"
---

# Enforce Sound Type Narrowing, NoInfer, and Branded Primitives

`as any`, unverified type assertions (`as User`), and sloppy `value is T` predicates silently disable the type checker at runtime boundaries. Rely on compiler-checked narrowing, `satisfies`, `NoInfer<T>`, branded domain primitives, and exhaustive `never` guards so invalid states fail at compile time.

## Incorrect

```ts
// 1. Unsound predicate lies about nested structure
function isOrder(x: unknown): x is { id: string; total: number } {
  return typeof x === 'object' && x !== null // Does not check id or total!
}

// 2. Second argument silently widens T instead of rejecting typo 'gren'
function createTheme<C extends string>(colors: readonly C[], defaultColor: C) {
  return { colors, defaultColor }
}
createTheme(['red', 'blue'], 'gren') // Compiles! T widens to 'red' | 'blue' | 'gren'

// 3. Raw strings let caller swap userId and orderId silently
function charge(userId: string, orderId: string) { /* ... */ }
```

## Correct

```ts
// 1. NoInfer<T> locks inference to the primary parameter
function createTheme<const C extends string>(colors: readonly C[], defaultColor: NoInfer<C>) {
  return { colors, defaultColor }
}
createTheme(['red', 'blue'], 'red') // Valid; 'gren' is now a compile error

// 2. satisfies validates shape while preserving literal keys/values
const ROUTES = {
  home: '/',
  settings: '/settings',
} as const satisfies Record<string, `/${string}`>

// 3. Zero-runtime-cost branded types prevent silent ID swaps
declare const brand: unique symbol
type Brand<T, Name extends string> = T & { readonly [brand]: Name }
export type UserId = Brand<string, 'UserId'>
export type OrderId = Brand<string, 'OrderId'>

export function parseUserId(raw: unknown): UserId {
  if (typeof raw !== 'string' || !raw.startsWith('usr_')) {
    throw new TypeError('Invalid UserId')
  }
  return raw as UserId
}

// 4. Exhaustive discriminated union check
type PaymentState =
  | { status: 'pending' }
  | { status: 'paid'; receiptId: string }
  | { status: 'failed'; reason: string }

function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`)
}

export function describePayment(state: PaymentState): string {
  switch (state.status) {
    case 'pending': return 'Processing'
    case 'paid': return `Paid (${state.receiptId})`
    case 'failed': return `Failed: ${state.reason}`
    default: return assertNever(state)
  }
}

// 5. Explicit variance annotations on generic interfaces catch subtle covariance bugs
export interface Producer<out T> { get(): T }
export interface Consumer<in T> { accept(value: T): void }
```

- Only write a custom type predicate (`x is T`) when runtime checks verify every required property — or delegate parsing of external JSON/HTTP payloads to a schema validator (`zod`, `valibot`, `arktype`) that derives the type from the runtime check.
- Use `in` / `out` variance modifiers on public generic container interfaces to document and enforce sound assignability and speed up structural checks.

## Verification

Run `tsc --noEmit` and add negative type tests (using `@ts-expect-error` assertions in `*.test-d.ts` or Vitest `expectTypeOf`) proving swapped branded IDs, invalid `NoInfer` defaults, and missing union branches fail compilation.
