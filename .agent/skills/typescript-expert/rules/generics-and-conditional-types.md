---
title: "Write Safe Generics, Conditional Types, and Tail Recursion"
summary: "Control union distribution with [T] extends [U], constrain infer clauses, use tail-recursive conditional types to prevent TS2589, and export referenced types to avoid TS4023."
kind: code
impact: standard
tags:
  - typescript
  - generics
  - conditional-types
  - type-level
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "TypeScript Handbook: Conditional Types"
    url: "https://www.typescriptlang.org/docs/handbook/2/conditional-types.html"
  - title: "TypeScript Handbook: Mapped Types"
    url: "https://www.typescriptlang.org/docs/handbook/2/mapped-types.html"
  - title: "TypeScript Handbook: Template Literal Types"
    url: "https://www.typescriptlang.org/docs/handbook/2/template-literal-types.html"
---

# Write Safe Generics, Conditional Types, and Tail Recursion

Complex type-level helpers often fail subtly through unintended union distribution, `TS2589` ("Type instantiation is excessively deep and possibly infinite"), or `TS4023` ("Exported variable has or is using name from external module but cannot be named") when declaration emit is enabled.

## Incorrect

```ts
// 1. Naked T distributes over unions: IsString<string | number> becomes boolean (true | false)!
type IsExactString<T> = T extends string ? true : false

// 2. Non-tail recursion hits TS2589 at ~50 iterations because work happens outside recursive call
type TrimSpaces<S extends string> = S extends ` ${infer Rest}` ? TrimSpaces<Rest> : S
type Reverse<T extends readonly unknown[]> =
  T extends readonly [infer Head, ...infer Tail] ? [...Reverse<Tail>, Head] : []

// 3. Unexported internal type leaks into inferred public return type -> TS4023 on declaration emit
interface InternalRecord { secret: string }
export function loadRecord() {
  return { secret: 'x' } as InternalRecord
}
```

## Correct

```ts
// 1. Tuple-wrap both sides to disable distribution when testing the whole union
type IsExactString<T> = [T] extends [string] ? true : false
type CheckUnion = IsExactString<string | number> // false

// 2. Tail-recursive accumulator handles up to ~1000 depth without TS2589
type Reverse<T extends readonly unknown[], Acc extends readonly unknown[] = []> =
  T extends readonly [infer Head, ...infer Tail]
    ? Reverse<Tail, [Head, ...Acc]>
    : Acc

// 3. Constrained infer avoids redundant nested conditionals (TS 4.7+)
type FirstString<T extends readonly unknown[]> =
  T extends readonly [infer Head extends string, ...unknown[]] ? Head : never

// 4. Explicit exported return type prevents TS4023 and stabilizes declaration emit
export interface PublicRecord { id: string }
export function loadRecord(id: string): PublicRecord {
  return { id }
}
```

- **When to distribute intentionally**: Naked `T extends U ? X : Y` is desired for filtering unions (`Exclude`, `Extract`, `NonNullable`); wrap `[T] extends [U]` whenever checking equality or preventing distribution over `never` (naked `never` evaluates directly to `never`).
- **Bound recursion on arbitrary types**: On deep JSON or object walkers (`DeepReadonly`, `Paths<T>`), cap depth with a small tuple counter or exclude built-ins (`Date`, `Map`, `Set`, functions) so recursive mapped types never explode on DOM or ORM types.
- **Avoid unnecessary generic parameters**: If a type parameter appears only once in a function signature and is not returned or related to another parameter, replace it with the constraint type directly.

## Verification

Run `npm exec --no -- tsc --noEmit` (and `npm exec --no -- tsc --declaration --emitDeclarationOnly` on library packages) against representative union, `never`, and deeply nested inputs to confirm zero `TS2589` or `TS4023` errors.
