---
title: Node.js Framework Selection
summary: Select Hono for edge/multi-runtime APIs, Fastify for schema-driven Node servers, NestJS for large modular teams, and Express 5 for legacy ecosystems using real workload constraints rather than synthetic benchmarks.
kind: reference
impact: high
tags: [nodejs, framework, hono, fastify, express]
applies_to: [nodejs, serverless, edge]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Anatomy of an HTTP Transaction
    url: https://nodejs.org/en/learn/http/anatomy-of-an-http-transaction
  - title: Hono Official Documentation
    url: https://hono.dev/docs/
  - title: Express Error Handling Guide
    url: https://expressjs.com/en/guide/error-handling.html
---

# Node.js Framework Selection

## Guidance

### 1. Decision Tree

```text
What is the deployment target and team profile?
├── Edge / Multi-runtime (CF Workers, Deno, Bun, Node) → Hono (Web Standard Request/Response, tiny footprint)
├── Container / VM JSON API with strong schema/plugin model → Fastify (JSON Schema validation, Pino logging, encapsulation)
├── Large multi-team enterprise codebase needing opinionated DI → NestJS (modules, DI container, OpenAPI/GraphQL)
├── Existing Express codebase or heavy Express middleware lock-in → Express 5 (native async rejection forwarding)
└── Full-stack React / Next.js app → Next.js Route Handlers or tRPC
```

Never rely on unsourced synthetic "req/s" or "ms cold start" claims—measure a thin vertical slice with your real auth, validation, and database driver on the target runtime.

### 2. Framework Trade-Off Matrix

| Factor | Hono | Fastify | Express 5 | NestJS |
|---|---|---|---|---|
| **Runtime portability** | Edge + Node + Bun + Deno | Node.js (+ Bun/Deno compat) | Node.js | Node.js |
| **Async error handling** | Built-in (`app.onError`) | Built-in (`setErrorHandler`) | Native in Express 5 (Express 4 requires wrapper) | Built-in exception filters |
| **Validation** | `@hono/zod-validator` / Standard Schema | Built-in JSON Schema + TypeBox/Zod | External middleware (`zod`) | `class-validator` / Zod pipes |
| **TypeScript DX** | Native end-to-end RPC inference | Strong typed route/plugin providers | `@types/express` | Native decorator/DI architecture |
| **DI built-in** | Manual / middleware context | Plugin encapsulation | Manual | Full built-in DI container |

### 3. Middleware Equivalents

| Feature | Hono | Fastify | Express 5 | NestJS |
|---|---|---|---|---|
| **CORS** | `hono/cors` | `@fastify/cors` | `cors` | `app.enableCors()` |
| **Security headers** | `hono/secure-headers` | `@fastify/helmet` | `helmet` | `helmet` |
| **Rate limit** | `hono-rate-limiter` | `@fastify/rate-limit` | `express-rate-limit` | `@nestjs/throttler` |
| **Logging** | `hono/logger` / Pino | Pino (built-in) | `pino-http` | Built-in / `nestjs-pino` |

### 4. Minimal Handler Snippets

```typescript
// Hono (portable across Cloudflare Workers, Deno, Bun, Node.js)
import { Hono } from 'hono';
const app = new Hono();
app.get('/api/users/:id', async (c) => {
  const user = await getUser(c.req.param('id'));
  return user ? c.json(user) : c.json({ error: 'NOT_FOUND' }, 404);
});
export default app;
```

```typescript
// Express 5: rejected promises in async handlers forward automatically to error middleware
import express from 'express';
const app = express();
app.get('/api/users/:id', async (req, res) => {
  const user = await getUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'NOT_FOUND' });
  res.json(user);
});
```

### 5. Anti-Patterns

| Don't | Do |
|---|---|
| Default to Express 4 without checking runtime or async error needs | Pick Hono/Fastify for greenfield, or Express 5 for Express ecosystems |
| Import nonexistent `hono/rate-limiter` built-in | Install `hono-rate-limiter` (or platform-native rate limiting) |
| Choose a framework from fabricated benchmark tables | Benchmark a real vertical slice on target hardware |
| Adopt NestJS for a 3-route serverless function | Match framework footprint to deployment & team scale |
