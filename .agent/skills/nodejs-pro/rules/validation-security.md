---
title: Node.js Validation and Security
summary: Validate all HTTP inputs and startup environment variables at the boundary with Zod or Valibot, enforce explicit CORS, rate limits, security headers, parameterized SQL, and secret redaction.
kind: reference
impact: critical
tags: [nodejs, validation, security, owasp]
applies_to: [nodejs, api, backend]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP Input Validation Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
  - title: OWASP Node.js Docker Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/NodeJS_Docker_Cheat_Sheet.html
---

# Node.js Validation and Security

## Guidance

### 1. Boundary Schema Validation (Requests + Startup Env)

Validate every untrusted payload (`body`, `params`, `query`, headers, webhook events) and every startup environment variable using **Zod** or **Valibot** (tree-shakeable for edge):

```typescript
import { z } from 'zod';

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  CORS_ORIGINS: z.string().default(''),
});

export const env = EnvSchema.parse(process.env); // Fail fast on missing/malformed config
```

For Hono, wire `@hono/zod-validator`; for Fastify, use built-in JSON Schema or `fastify-type-provider-zod`. Reject unknown fields on sensitive payloads (`z.strictObject`) to prevent mass assignment.

### 2. Security Middleware Stack

```typescript
// Hono security defaults
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { rateLimiter } from 'hono-rate-limiter';

const allowedOrigins = env.CORS_ORIGINS.split(',').filter(Boolean);
app.use('*', secureHeaders());
app.use('*', cors({ origin: allowedOrigins }));
app.use('*', rateLimiter({ windowMs: 60_000, limit: 100, keyGenerator: c => c.req.header('x-forwarded-for') ?? 'unknown' }));
```

On Fastify, register `@fastify/helmet`, `@fastify/cors` (explicit allowlist—never `origin: '*'` with `credentials: true`), and `@fastify/rate-limit`. Enforce explicit JSON body size caps (`bodyLimit`) to block memory-exhaustion payloads.

### 3. Hardening Checklist

| Vector | Control |
|---|---|
| **SQL injection** | Strictly parameterized queries (Drizzle/Prisma/prepared statements)—never template SQL |
| **Password storage** | `argon2id` (preferred) or `scrypt` (`node:crypto`)—never fast hashes (SHA-256/MD5) |
| **Path traversal** | `path.resolve(root, input)` and verify resolved path stays inside `root + path.sep` |
| **Prototype pollution** | Use `Map` or `Object.create(null)` for untrusted keys; reject `__proto__`/`constructor` |
| **Code execution** | Ban `eval()`, `new Function()`, and unsanitized `child_process.exec()` |
| **Container runtime** | Run as non-root `USER node`, minimal base image, locked `npm ci`/`pnpm --frozen-lockfile` |
| **Secrets & logs** | Redact tokens/cookies/passwords in Pino; never commit `.env` files |
