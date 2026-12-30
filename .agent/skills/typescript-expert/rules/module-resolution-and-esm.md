---
title: "Align Module Resolution, ESM Specifiers, and Package Exports"
summary: "Match moduleResolution (nodenext vs bundler) to your runtime, order package.json exports with types first, and audit dual CJS/ESM packages with @arethetypeswrong/cli."
kind: reference
impact: high
tags:
  - typescript
  - esm
  - module-resolution
  - package-exports
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "TypeScript Modules Reference"
    url: "https://www.typescriptlang.org/docs/handbook/modules/reference.html"
  - title: "Choosing TypeScript Module Compiler Options"
    url: "https://www.typescriptlang.org/docs/handbook/modules/guides/choosing-compiler-options.html"
  - title: "TypeScript moduleResolution TSConfig Reference"
    url: "https://www.typescriptlang.org/tsconfig/#moduleResolution"
---

# Align Module Resolution, ESM Specifiers, and Package Exports

## Guidance

Most confusing TypeScript import errors (`TS2307`, `TS2834`, `TS1479`, or runtime `ERR_MODULE_NOT_FOUND` despite clean `tsc`) stem from mismatching `moduleResolution`, `package.json` `"type"`, and import specifiers.

### Choose the Right `module` / `moduleResolution` Pair

| Target Environment | `module` | `moduleResolution` | Import Specifiers |
|---|---|---|---|
| **Node.js ESM/CJS app or published npm library** | `"nodenext"` | `"nodenext"` | Explicit output extensions (`./foo.js`), or `.ts` when paired with `rewriteRelativeImportExtensions` / Node native TS execution |
| **Bundled web app (Vite, Next.js, esbuild, Webpack)** | `"esnext"` | `"bundler"` | Extensionless imports allowed; `noEmit: true` (bundler emits JS) |
| **Node.js native TS execution (`node app.ts`, no emit)** | `"nodenext"` | `"nodenext"` | Explicit `.ts` extensions + `erasableSyntaxOnly: true` + `noEmit: true` |

- Never use legacy `"moduleResolution": "node"` (`node10`): it ignores `package.json` `"exports"` maps and causes silent mismatches with modern packages.
- Always enable `"verbatimModuleSyntax": true` so `import type` is enforced consistently and bundlers/Node type-strippers never leave dangling value imports.

### Publishable `package.json` `exports` Ordering

Inside conditional `exports`, **`"types"` MUST come first** within every export condition branch; TypeScript stops at the first matching condition:

```json
{
  "name": "@acme/sdk",
  "type": "module",
  "exports": {
    ".": {
      "import": {
        "types": "./dist/esm/index.d.ts",
        "default": "./dist/esm/index.js"
      },
      "require": {
        "types": "./dist/cjs/index.d.cts",
        "default": "./dist/cjs/index.cjs"
      }
    }
  }
}
```

### Dual CJS/ESM Hazards & Verification

- **Separate `.d.ts` and `.d.cts` declarations**: Sharing one `.d.ts` across both `import` and `require` breaks `moduleResolution: "nodenext"` ("Masquerading as CJS/ESM") because TypeScript determines a declaration file's module format from its extension (`.d.mts`/`.d.cts`) and nearest `package.json` `"type"`.
- **Prefer ESM-only when targeting Node 20.19+/22+**: Modern Node supports `require(esm)` for synchronous ESM graphs, eliminating dual-package hazard in most new libraries.
- **Verify before publishing**: Run `npm exec --no -- tsc --noEmit --traceResolution` to diagnose resolution paths, and run `npm exec --no -- @arethetypeswrong/cli --pack .` on npm packages to catch broken `exports` or ESM/CJS declaration mismatches before release.
