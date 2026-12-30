# Typescript Expert Agent Rules

> Generated from 5 source rules for typescript-expert v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Align Module Resolution, ESM Specifiers, and Package Exports](rules/module-resolution-and-esm.md) | Match moduleResolution (nodenext vs bundler) to your runtime, order package.json exports with types first, and audit dual CJS/ESM packages with @arethetypeswrong/cli. |
| high | reference | [Scale Monorepos and Diagnose Compiler Performance](rules/monorepo-and-compiler-performance.md) | Structure TypeScript monorepos with solution-style tsconfig references and tsc -b, annotate public APIs explicitly, and profile slow checks with --generateTrace. |
| high | code | [Configure Strict TSConfig and TypeScript 5.8–6.0 Readiness](rules/tsconfig-and-ts6-readiness.md) | Enable erasableSyntaxOnly, verbatimModuleSyntax, noUncheckedIndexedAccess, and isolatedDeclarations where needed while removing deprecated baseUrl for TypeScript 6.0 and native Node type stripping. |
| high | code | [Enforce Sound Type Narrowing, NoInfer, and Branded Primitives](rules/type-narrowing-and-soundness.md) | Replace unsafe casts and unsound type predicates with satisfies, NoInfer<T>, branded domain types, exhaustive never checks, and explicit in/out variance annotations. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | code | [Write Safe Generics, Conditional Types, and Tail Recursion](rules/generics-and-conditional-types.md) | Control union distribution with [T] extends [U], constrain infer clauses, use tail-recursive conditional types to prevent TS2589, and export referenced types to avoid TS4023. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
