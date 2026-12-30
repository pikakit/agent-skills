---
title: Node.js Service Architecture Decision
summary: Choose the smallest maintained framework matching deployment targets, isolate domain logic from HTTP, enforce boundary schemas, propagate AbortSignal deadlines, pool CPU workers, and handle graceful shutdown.
kind: decision
impact: high
tags: [nodejs, architecture, runtime]
applies_to: [nodejs, serverless, containers]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js v22 LTS API Documentation
    url: https://nodejs.org/docs/latest-v22.x/api/
  - title: Node.js Don't Block the Event Loop
    url: https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop
---

# Node.js Service Architecture Decision

## Decision

Use the smallest maintained framework that satisfies transport, lifecycle, and runtime portability requirements (Hono for edge/multi-runtime, Fastify for Node JSON services, NestJS for large modular teams, Express 5 for Express ecosystems). Keep domain logic independent of HTTP objects, run ESM with `node:` imports and Import Attributes (`with { type: 'json' }`), validate at boundaries, propagate `AbortSignal` deadlines, pool worker threads for CPU work, and implement bounded graceful shutdown.

## Use When

- Building HTTP, event-driven, worker, or serverless Node.js 22/24 (or Bun/Deno) services.
- Choosing ESM, native TypeScript stripping (`erasableSyntaxOnly`), a framework, or concurrency strategy.
- Correcting event-loop stalls, unhandled rejections, or shutdown connection drops.

## Avoid When

- Browser rendering is the primary concern.
- The workload is predominantly heavy numeric/GPU computation better suited to a dedicated native or Python worker.
- A platform-owned runtime contract (e.g., Cloudflare `workerd`) requires platform-specific runtime guidance (`cloudflare-workers`).

## Trade-offs

- Minimal frameworks (Hono, Fastify) reduce startup cost and magic but require explicit architecture conventions.
- Batteries-included frameworks (NestJS) standardize large teams at higher footprint and indirection.
- Pooled worker threads keep the event loop responsive under CPU bursts but add serialization and shutdown coordination overhead.

## Verification

Measure event-loop delay (`monitorEventLoopDelay`), latency percentiles, memory, and error rates under representative load. Test malformed input, downstream timeout (`AbortSignal.timeout`), client disconnect abort, worker-pool backpressure, unhandled rejection exit, `SIGTERM` drain, and rollback compatibility.
