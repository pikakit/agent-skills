---
title: JavaScript Runtime Deltas (Bun and Deno vs. Node.js)
summary: Account for Bun and Deno differences from Node.js across lockfiles, native SQLite, native TypeScript, Deno npm/jsr specifiers and permission flags, and Node compatibility verification in CI.
kind: reference
impact: standard
tags: [nodejs, bun, deno, runtimes]
applies_to: [nodejs, serverless, containers]
last_reviewed: "2026-12-30"
sources:
  - title: Bun Node.js Compatibility Documentation
    url: https://bun.sh/docs/runtime/nodejs-compat
  - title: Deno Security and Permissions Documentation
    url: https://docs.deno.com/runtime/fundamentals/security/
  - title: Node.js TypeScript Support Documentation
    url: https://nodejs.org/api/typescript.html
---

# JavaScript Runtime Deltas (Bun and Deno vs. Node.js)

## Guidance

### 1. Side-by-Side Runtime Matrix

| Dimension | Node.js 22/24 LTS | Bun | Deno 2 |
|---|---|---|---|
| **Lockfile** | `package-lock.json` / `pnpm-lock.yaml` | `bun.lock` (text JSONC; replaces binary `bun.lockb`) | `deno.lock` |
| **TypeScript** | Native erasable type stripping (Node 22.18+/24; no typecheck) | Native transpiler (supports `enum`/JSX; no typecheck) | Native TS + built-in `deno check` |
| **Native SQLite** | `node:sqlite` (`DatabaseSync`) | `bun:sqlite` (sync, zero-dep) | `node:sqlite` / `@db/sqlite` |
| **Permissions** | Ambient OS process permissions (experimental `--permission`) | Ambient OS process permissions | Deny-by-default (`--allow-net`, `--allow-read`, `--allow-env`) |
| **Package specifiers** | `package.json` + `node_modules` | `package.json` + `node_modules` | `deno.json` imports, `npm:<pkg>@<ver>`, `jsr:<scope>/<pkg>` |

### 2. Bun Engineering Deltas

- Commit text-based **`bun.lock`** (Bun 1.2+) so diffs remain code-reviewable instead of opaque `bun.lockb` binaries.
- Prefer standard Web APIs (`fetch`, `Request`/`Response`, `crypto.subtle`) and `node:*` imports for portable libraries; isolate Bun-only APIs (`Bun.serve`, `Bun.file`, `bun:sqlite`) behind thin adapter modules if portability to Node.js matters.
- Verify native N-API addons, `node:worker_threads`, and `node:vm` edge cases directly under the exact pinned Bun version in CI rather than assuming 100% Node parity.

### 3. Deno 2 Engineering Deltas

- Pin dependencies explicitly in `deno.json` (`imports` map with `npm:` and `jsr:` specifiers) and commit `deno.lock` (`deno install --frozen` in CI).
- Treat Deno's deny-by-default permission sandbox as a production security boundary: scope flags minimally (`--allow-net=api.example.com:443 --allow-env=DATABASE_URL,PORT --allow-read=./config`) instead of passing `--allow-all` (`-A`) in production containers.
- Use `deno task`, `deno lint`, `deno fmt --check`, and `deno check` as built-in quality gates without redundant third-party tooling.

### 4. Multi-Runtime Verification Rule

Never assume a Node.js package runs identically on Bun or Deno (or vice versa): run the real integration test suite on every target runtime declared in `engines` / CI before publishing.
