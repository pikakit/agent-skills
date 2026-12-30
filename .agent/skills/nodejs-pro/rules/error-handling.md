---
title: Node.js Error Handling and Structured Logging
summary: Classify operational vs programmer errors with typed AppError subclasses, translate them centrally in Fastify, Hono, or Express 5, redact client responses, and log structured JSON with Pino.
kind: reference
impact: high
tags: [nodejs, errors, logging, observability]
applies_to: [nodejs, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Errors Documentation
    url: https://nodejs.org/api/errors.html
  - title: Express Error Handling Guide
    url: https://expressjs.com/en/guide/error-handling.html
---

# Node.js Error Handling and Structured Logging

## Guidance

### 1. Typed Domain Error Hierarchy

```typescript
export type HttpErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 503;

export class AppError extends Error {
  readonly statusCode: HttpErrorStatus;
  readonly code: string;
  readonly isOperational: boolean;
  readonly details?: unknown;

  constructor(
    message: string,
    statusCode: HttpErrorStatus,
    code: string,
    options?: { cause?: unknown; details?: unknown; isOperational?: boolean },
  ) {
    super(message, { cause: options?.cause });
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = options?.details;
    this.isOperational = options?.isOperational ?? true;
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 422, 'VALIDATION_ERROR', { details });
  }
}
```

### 2. Centralized Framework Error Translation

- **Fastify**: `app.setErrorHandler((err, req, reply) => ...)` catches both sync and async rejections automatically.
- **Hono**: `app.onError((err, c) => ...)` catches route/middleware errors cleanly; return `c.json({ error: err.code, message: err.message }, err.statusCode)` with typed `HttpErrorStatus` (no `as any`).
- **Express 5**: Rejected promises in `async` route handlers automatically forward to 4-argument error middleware `(err, req, res, next)` (only legacy Express 4 requires `express-async-errors` or a manual wrapper).

Never leak stack traces, SQL errors, file paths, or environment variables in client responses—return `{ error, message, requestId }` and log the full `err` (with `cause`) internally.

### 3. Operational vs. Programmer Errors and Graceful Shutdown

- **Operational errors** (404, 409, 422, 429, upstream 503): handle deterministically and return stable JSON error codes.
- **Programmer errors** (`uncaughtException`, `unhandledRejection`): log fatal structured context, close the HTTP server and worker pools within a bounded shutdown grace timer, and exit non-zero (`process.exit(1)`) so the orchestrator restarts a clean process.

### 4. Structured JSON Logging (Pino)

Log searchable JSON objects (`logger.error({ err, requestId, path }, 'user_fetch_failed')`) with `redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token']` rather than interpolated `console.log` strings.
