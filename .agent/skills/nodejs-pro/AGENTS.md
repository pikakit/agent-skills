# Nodejs Pro Agent Rules

> Generated from 9 source rules for nodejs-pro v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Node.js Service Boundaries](rules/architecture-patterns.md) | Separate HTTP transport controllers, framework-agnostic domain services, and repository adapters with unidirectional dependencies and explicit manual DI scaled to service size. |
| high | reference | [Node.js Async, AbortSignal, Streams, and Pooled Workers](rules/async-patterns.md) | Bound all outbound I/O with AbortSignal.timeout() and AbortSignal.any(), stream large payloads, monitor event-loop delay, and run CPU work in a bounded reusable worker pool instead of per-request new  |
| high | decision | [Node.js Service Architecture Decision](rules/engineering-spec.md) | Choose the smallest maintained framework matching deployment targets, isolate domain logic from HTTP, enforce boundary schemas, propagate AbortSignal deadlines, pool CPU workers, and handle graceful s |
| high | reference | [Node.js Error Handling and Structured Logging](rules/error-handling.md) | Classify operational vs programmer errors with typed AppError subclasses, translate them centrally in Fastify, Hono, or Express 5, redact client responses, and log structured JSON with Pino. |
| high | reference | [Node.js Framework Selection](rules/framework-selection.md) | Select Hono for edge/multi-runtime APIs, Fastify for schema-driven Node servers, NestJS for large modular teams, and Express 5 for legacy ecosystems using real workload constraints rather than synthet |
| high | reference | [Node.js 22/24 Runtime, ESM, Import Attributes, and Native TypeScript](rules/runtime-modules.md) | Use ESM with node: prefixes, Import Attributes (with { type: 'json' }), import.meta.dirname, Node 22.18+/24 unflagged native TypeScript with erasableSyntaxOnly, and built-in fetch/WebSocket/AbortSigna |
| high | reference | [Node.js Testing Strategy](rules/testing-strategy.md) | Test critical domain logic, error paths, and HTTP boundaries with Vitest or node:test using strictly typed narrow mock interfaces instead of as any casts. |
| critical | reference | [Node.js Validation and Security](rules/validation-security.md) | Validate all HTTP inputs and startup environment variables at the boundary with Zod or Valibot, enforce explicit CORS, rate limits, security headers, parameterized SQL, and secret redaction. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [JavaScript Runtime Deltas (Bun and Deno vs. Node.js)](rules/js-runtimes-bun-deno.md) | Account for Bun and Deno differences from Node.js across lockfiles, native SQLite, native TypeScript, Deno npm/jsr specifiers and permission flags, and Node compatibility verification in CI. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
