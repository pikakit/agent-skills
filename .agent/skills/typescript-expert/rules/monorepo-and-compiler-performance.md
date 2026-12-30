---
title: "Scale Monorepos and Diagnose Compiler Performance"
summary: "Structure TypeScript monorepos with solution-style tsconfig references and tsc -b, annotate public APIs explicitly, and profile slow checks with --generateTrace."
kind: reference
impact: high
tags:
  - typescript
  - monorepo
  - performance
  - project-references
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "TypeScript Project References Handbook"
    url: "https://www.typescriptlang.org/docs/handbook/project-references.html"
  - title: "TypeScript TSConfig Reference (composite & incremental)"
    url: "https://www.typescriptlang.org/tsconfig/"
---

# Scale Monorepos and Diagnose Compiler Performance

## Guidance

Type-checking slows down super-linearly when an entire monorepo compiles as one giant program or when complex inferred types cross package boundaries.

### Solution-Style Monorepo Layout

1. Make the root `tsconfig.json` a solution file with `"files": []` and `"references"` pointing to workspace packages so `tsc -b` builds only changed packages in topological order:
   ```jsonc
   // Root tsconfig.json
   {
     "files": [],
     "references": [
       { "path": "./packages/core" },
       { "path": "./apps/web" }
     ]
   }
   ```
2. Set `"composite": true`, `"incremental": true`, and `"declarationMap": true` in each referenced library `tsconfig.json` (enabling Go-to-Definition directly to `.ts` source across packages without re-checking library internals).
3. Run `tsc -b` in CI (not `tsc --noEmit` at the root) and persist `.tsbuildinfo` files in your build cache (Turborepo/Nx/CI cache).

### Compiler Performance Diagnostics

When type-checking exceeds a few seconds, measure before guessing:

```bash
# 1. Inspect file count, instantiations, check time, and memory
npm exec --no -- tsc --noEmit --extendedDiagnostics

# 2. Emit Chrome-compatible trace + hotspots summary
npm exec --no -- tsc --noEmit --generateTrace ./ts-trace
npm exec --no -- @typescript/analyze-trace ./ts-trace
```

### High-Impact Speed Fixes

- **Annotate exported function return types**: Especially for ORM queries, Zod schemas, tRPC routers, and React hooks. Inferred mega-types force `tsc` to re-evaluate deep type graphs in every consumer file and break `isolatedDeclarations`.
- **Prefer `interface extends` over `&` intersections**: `tsc` caches flat object property maps for `interface extends`, whereas chained `A & B & C` intersections recompute merged members repeatedly (especially when distributed across large unions).
- **Avoid Cartesian template-literal or union explosions**: Multiplying three 30-member unions (`${A}-${B}-${C}`) creates 27,000 union members and stalls IDE autocomplete.
- **Scope `include`/`exclude` and `types`**: Exclude build outputs (`dist`, `.next`, `coverage`), enable `skipLibCheck: true`, and declare explicit `"types": [...]` so unused `@types/*` packages are never loaded into every program.
