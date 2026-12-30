---
name: nodejs-pro
description: This skill should be used when the user asks to "build a Node.js service", "choose a Node framework", "fix event-loop blocking", "design async code", or "harden a Node API". Do not use it for browser UI or database schema design.
metadata:
  id: nodejs-pro
  schema_version: "2.0.0"
  type: knowledge
  category: backend
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["build a Node.js service", "choose a Node framework", "fix event-loop blocking", "design async code", "harden a Node API"]
  negative_triggers: ["build a browser component", "design a database schema", "write a Python service"]
  coordinates_with: [api-architect, data-modeler, auth-patterns, problem-checker, typescript-expert]
  capabilities: [service-architecture, async-design, framework-selection, runtime-hardening, testing]
  platforms: [nodejs, serverless, containers]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Node.js Backend Engineering

Design observable, bounded, cancellation-aware TypeScript services on Node.js 22/24 LTS (and multi-runtime targets like Bun or Deno) around a non-blocking event loop.

## Workflow

1. Confirm the target runtime (Node 22/24 LTS, Bun, or Deno), ESM format, deployment target, and latency budget.
2. Define request, domain, persistence, and external-service boundaries before choosing a framework.
3. Validate and normalize every untrusted boundary (Zod/Valibot) including startup environment config.
4. Propagate deadlines and cancellation (`AbortSignal.timeout()`, `AbortSignal.any()`) through downstream calls.
5. Offload CPU-bound work to a bounded worker pool and stream large payloads rather than buffering in memory.
6. Emit structured JSON errors, logs (Pino), metrics, traces, and graceful `SIGTERM` shutdown without sensitive data.
7. Test success, validation, authorization, dependency failure, timeout, cancellation, and shutdown paths.

## LLM Red Flags

- Using legacy `assert { type: 'json' }` (removed in Node 22) instead of Import Attributes `with { type: 'json' }`.
- Writing non-erasable TypeScript (`enum`, `namespace`, parameter properties) under Node 22.18+/24 unflagged native type stripping without `"erasableSyntaxOnly": true`.
- Spawning a fresh `new Worker()` on every incoming HTTP request instead of a bounded reusable worker pool.
- Calling `fetch()` without `AbortSignal.timeout()` or `AbortSignal.any([reqSignal, timeoutSignal])`.
- Importing Node built-ins without the `node:` prefix (`'fs'` instead of `'node:fs/promises'`) or using `__dirname` instead of `import.meta.dirname`.
- Using `as any` in unit test mocks or citing fabricated throughput numbers when selecting frameworks.

## Routing

| Concern | Read |
|---|---|
| Runtime, ESM, Import Attributes, native TS | [runtime-modules.md](rules/runtime-modules.md) |
| Bun and Deno vs. Node.js runtime deltas | [js-runtimes-bun-deno.md](rules/js-runtimes-bun-deno.md) |
| Framework choice (Hono, Fastify, Express 5, NestJS) | [framework-selection.md](rules/framework-selection.md) |
| Layer boundaries | [architecture-patterns.md](rules/architecture-patterns.md) |
| Concurrency, `AbortSignal`, streams, worker pools | [async-patterns.md](rules/async-patterns.md) |
| Error taxonomy and Express 5 / Fastify / Hono handlers | [error-handling.md](rules/error-handling.md) |
| Input validation and security | [validation-security.md](rules/validation-security.md) |
| Typed testing strategy (`Vitest`, `node:test`) | [testing-strategy.md](rules/testing-strategy.md) |
| Cross-cutting architecture decision | [engineering-spec.md](rules/engineering-spec.md) |

## Release Gate

Require strict type checking, deterministic tests, dependency review, zero unhandled rejections, zero blocking I/O on request paths, graceful shutdown, and an exercised rollback.
