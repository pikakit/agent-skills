---
title: "Configure Strict TSConfig and TypeScript 5.8–6.0 Readiness"
summary: "Enable erasableSyntaxOnly, verbatimModuleSyntax, noUncheckedIndexedAccess, and isolatedDeclarations where needed while removing deprecated baseUrl for TypeScript 6.0 and native Node type stripping."
kind: code
impact: high
tags:
  - typescript
  - tsconfig
  - ts6
  - erasable-syntax
  - strictness
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "TypeScript 5.8 Release Notes (erasableSyntaxOnly & Import Rewriting)"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-8.html"
  - title: "TypeScript 6.0 Release Notes"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html"
  - title: "TypeScript TSConfig Reference"
    url: "https://www.typescriptlang.org/tsconfig/"
  - title: "Node.js TypeScript Type-Stripping Documentation"
    url: "https://nodejs.org/api/typescript.html"
---

# Configure Strict TSConfig and TypeScript 5.8–6.0 Readiness

Modern TypeScript (5.8–6.0) and Node.js 22/24 native type stripping require erasable syntax, explicit type-only imports, and removal of deprecated resolution options. Legacy `baseUrl` triggers `TS5107` in TypeScript 6.0, mixing `noEmit: true` with `declaration: true` creates an invalid config, and non-erasable constructs (`enum`, `namespace` with runtime values, constructor parameter properties) fail under Node's `--experimental-strip-types` / default type stripping.

## Incorrect

```jsonc
// tsconfig.json — breaks TS 6.0 and contradicts itself
{
  "compilerOptions": {
    "target": "ES2020",
    "baseUrl": ".",               // Deprecated / TS5107 error in TS 6.0
    "noEmit": true,
    "declaration": true,          // Contradicts noEmit: true
    "declarationMap": true
  }
}
```

```ts
// Non-erasable syntax fails under erasableSyntaxOnly and Node 22/24 native TS execution
export enum Role {
  Admin = 'admin',
  Member = 'member',
}

export class Session {
  constructor(public readonly userId: string) {} // Parameter property emits runtime code
}
```

## Correct

```jsonc
// tsconfig.json — strict app baseline (see rules/tsconfig-strict.json)
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2024",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "noEmit": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "noUncheckedIndexedAccess": true,
    "noUncheckedSideEffectImports": true,
    "exactOptionalPropertyTypes": true,
    "types": ["node"],
    "paths": { "@/*": ["./src/*"] }
  }
}
```

```ts
// Erasable equivalents compatible with Node 22/24 native execution and TS 6.0
export const Role = {
  Admin: 'admin',
  Member: 'member',
} as const
export type Role = (typeof Role)[keyof typeof Role]

export class Session {
  readonly userId: string
  constructor(userId: string) {
    this.userId = userId
  }
}
```

- **Library emit (`isolatedDeclarations: true`)**: In publishable packages, remove `noEmit: true`, enable `declaration: true`, `declarationMap: true`, and `isolatedDeclarations: true` so parallel tools (`oxc`, `swc`, `tsc`) can emit `.d.ts` files without full cross-file type inference.
- **Direct `.ts` specifiers (`rewriteRelativeImportExtensions: true`)**: When shipping Node scripts executed directly from `.ts` source and also compiled via `tsc`, enable `rewriteRelativeImportExtensions` so `./foo.ts` rewrites cleanly to `./foo.js` on emit.
- **Explicit `types`**: TypeScript 6.0 defaults `types` to `[]` instead of auto-loading every `@types/*` package; explicitly list needed ambient types (e.g., `"types": ["node"]`) to avoid missing globals and speed up builds.

## Verification

Run `npm exec --no -- tsc --noEmit` (and `npm exec --no -- tsc --showConfig` to inspect effective flags). For Node-executed TypeScript modules, execute a smoke entry with `node src/entry.ts` on Node 22.18+/24+ to confirm zero non-erasable syntax errors.
