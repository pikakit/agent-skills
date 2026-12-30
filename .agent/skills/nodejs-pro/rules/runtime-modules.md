---
title: Node.js 22/24 Runtime, ESM, Import Attributes, and Native TypeScript
summary: "Use ESM with node: prefixes, Import Attributes (with { type: 'json' }), import.meta.dirname, Node 22.18+/24 unflagged native TypeScript with erasableSyntaxOnly, and built-in fetch/WebSocket/AbortSignal."
kind: reference
impact: high
tags: [nodejs, esm, import-attributes, typescript]
applies_to: [nodejs]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js ECMAScript Modules Documentation
    url: https://nodejs.org/api/esm.html
  - title: Node.js TypeScript Support Documentation
    url: https://nodejs.org/api/typescript.html
  - title: Node.js Global Objects Documentation
    url: https://nodejs.org/api/globals.html
---

# Node.js 22/24 Runtime, ESM, Import Attributes, and Native TypeScript

## Guidance

### 1. ESM, `node:` Built-In Specifiers, and Built-In Web APIs

Default all new services and libraries to ESM (`"type": "module"` in `package.json`) on Node 22/24 LTS.

- Always import built-ins with explicit `node:` specifiers (`node:fs/promises`, `node:path`, `node:http`, `node:test`) to prevent package-name shadowing and clarify runtime dependencies.
- Use Node's built-in `fetch`, `WebSocket`, `AbortSignal.timeout()`, `AbortSignal.any()`, `crypto.subtle`, and `structuredClone` rather than adding legacy polyfills (`node-fetch`, `axios` when not needed, `ws` client).

### 2. Import Attributes (`with`, Not Deprecated `assert`) and `import.meta.dirname`

Node 22 removed the legacy `assert { type: 'json' }` syntax in favor of standard **Import Attributes**:

```typescript
// Standard Import Attributes (Node 22/24+)
import pkg from './package.json' with { type: 'json' };

// Native ESM directory/file paths (Node 20.11+, 22, 24 — no fileURLToPath boilerplate)
import { join } from 'node:path';
const configPath = join(import.meta.dirname, 'config.json');
const currentFile = import.meta.filename;
```

### 3. Native TypeScript Type Stripping (Node 22.18+ / Node 24)

Node 22.18+ and Node 24 execute `.ts` files directly by stripping type annotations without flags. Because stripping performs **no type checking** and **no syntax emit**:
- Enable `"erasableSyntaxOnly": true` (TypeScript 5.8+) and `"rewriteRelativeImportExtensions"` / explicit `.ts` or `.js` imports as appropriate in `tsconfig.json`.
- Avoid non-erasable TypeScript constructs (`enum`, `namespace` with runtime code, constructor parameter properties `constructor(private repo: Repo)`) when running directly on Node's native stripper—prefer `as const` objects/unions and explicit class fields.
- Always run `tsc --noEmit` in CI—type stripping skips type verification at runtime.

```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "target": "ES2024",
    "strict": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "noEmit": true
  }
}
```

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| `import pkg from './package.json' assert { type: 'json' }` | `import pkg from './package.json' with { type: 'json' }` |
| `import fs from 'fs'` | `import { readFile } from 'node:fs/promises'` |
| `__dirname` / manual `fileURLToPath` on Node 22+ | `import.meta.dirname` and `import.meta.filename` |
| `enum` / parameter properties with native TS stripping | `as const` unions + `"erasableSyntaxOnly": true` |
| Treat `node app.ts` as a typecheck | Run `tsc --noEmit` in CI alongside tests |
