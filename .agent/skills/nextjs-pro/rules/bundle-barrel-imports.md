---
title: "Eliminate Heavy Barrel File Imports"
summary: "Import directly from source modules or enable experimental.optimizePackageImports in next.config to prevent giant icon/UI barrels from bloating cold starts and builds."
kind: code
impact: critical
tags:
  - nextjs
  - bundle
  - tree-shaking
  - barrel-files
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js optimizePackageImports Config Reference"
    url: "https://nextjs.org/docs/app/api-reference/config/next-config-js/optimizePackageImports"
  - title: "Next.js Package Bundling Guide"
    url: "https://nextjs.org/docs/app/guides/package-bundling"
---

# Eliminate Heavy Barrel File Imports

Barrel entry files (`index.ts` re-exporting hundreds or thousands of icons/components) force bundlers and Node/Turbopack module resolution to traverse massive graphs, hurting dev boot time, HMR, client chunk size, and serverless cold starts.

## Incorrect

```tsx
// Pulls large re-export graphs for packages not auto-optimized by Next.js
import { Check, X, Menu } from 'my-internal-ui-kit'
import { Button, Dialog } from '@acme/design-system'
```

## Correct

```tsx
// Option 1: Direct module imports (works everywhere, including internal workspace packages)
import { Button } from '@acme/design-system/button'
import { Dialog } from '@acme/design-system/dialog'
```

```ts
// Option 2: Configure optimizePackageImports in next.config.ts for ergonomic named imports
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: ['@acme/design-system', 'my-internal-ui-kit'],
  },
}

export default nextConfig
```

- Next.js already optimizes several popular packages (such as `lucide-react`, `@mui/material`, `lodash`, `date-fns`) automatically, but custom internal component libraries and unlisted third-party barrels still require explicit configuration or direct imports.
- Avoid creating catch-all `components/index.ts` barrels inside your own `src/` tree that mix Server and Client Components; a single `'use client'` re-export can pull unnecessary code into client chunks.

## Verification

Run `ANALYZE=true next build` (with `@next/bundle-analyzer`) or inspect `.next/` route chunk sizes and confirm only the imported components appear in the route bundle.
