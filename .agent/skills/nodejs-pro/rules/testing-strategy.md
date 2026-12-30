---
title: Node.js Testing Strategy
summary: Test critical domain logic, error paths, and HTTP boundaries with Vitest or node:test using strictly typed narrow mock interfaces instead of as any casts.
kind: reference
impact: high
tags: [nodejs, testing, vitest, node-test]
applies_to: [nodejs, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Built-in Test Runner
    url: https://nodejs.org/api/test.html
  - title: Vitest Documentation
    url: https://vitest.dev/guide/
---

# Node.js Testing Strategy

## Guidance

### 1. Test Runner Selection

| Tool | Best For | Setup |
|---|---|---|
| **Vitest** | Full-stack TypeScript / Vite apps, rich mocking & watch DX | Minimal `vitest.config.ts` |
| **`node:test`** | Zero-dependency backend services, CLIs, and libraries | Built into Node 22/24 (`node --test`) |

Focus test coverage on critical business logic, boundary validation, authorization, error translation, timeout/cancellation, and DB/HTTP integration—not framework internals.

### 2. Strictly Typed Unit Tests (Zero `as any` Mocks)

Define a narrow dependency interface (`Pick<UserRepository, ...>` or a `UserStore` port) so mocks are 100% type-checked without `as any`:

```typescript
// Vitest: strictly typed repository port
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserService, type UserStore } from './user.service.js';

describe('UserService', () => {
  let store: { findById: ReturnType<typeof vi.fn<UserStore['findById']>>; create: ReturnType<typeof vi.fn<UserStore['create']>> };
  let service: UserService;

  beforeEach(() => {
    store = {
      findById: vi.fn<UserStore['findById']>(),
      create: vi.fn<UserStore['create']>(),
    };
    service = new UserService(store);
  });

  it('returns user when found', async () => {
    const user = { id: '1', name: 'Alice', email: 'alice@example.com' };
    store.findById.mockResolvedValue(user);

    await expect(service.getUser('1')).resolves.toEqual(user);
    expect(store.findById).toHaveBeenCalledWith('1');
  });

  it('throws NotFoundError when user is missing', async () => {
    store.findById.mockResolvedValue(null);
    await expect(service.getUser('999')).rejects.toThrow('User not found');
  });
});
```

```typescript
// node:test (zero dependencies, strictly typed)
import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import { UserService, type UserStore } from './user.service.js';

describe('UserService (node:test)', () => {
  let store: UserStore;
  let service: UserService;

  beforeEach(() => {
    store = {
      findById: mock.fn<UserStore['findById']>(async () => null),
      create: mock.fn<UserStore['create']>(async data => ({ id: '1', ...data })),
    };
    service = new UserService(store);
  });

  it('throws when user is missing', async () => {
    await assert.rejects(() => service.getUser('999'), { message: 'User not found' });
  });
});
```

### 3. HTTP Boundary Integration Tests

Exercise full serialization, schema validation, and error handlers through in-memory HTTP injection (`app.inject()` on Fastify or `app.request()` on Hono) rather than invoking controller functions directly:

```typescript
const response = await app.inject({
  method: 'POST',
  url: '/users',
  payload: { email: 'not-an-email', name: 'Ada' },
});
expect(response.statusCode).toBe(422);
expect(response.json()).toMatchObject({ error: 'VALIDATION_ERROR' });
```

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Cast incomplete mocks with `as any` | Inject narrow typed interfaces (`UserStore`) |
| Share mutable database/env state across tests | Reset fixtures and stubbed env per test |
| Skip timeout, cancellation, and 4xx/5xx error paths | Cover both happy and failure contracts |
| Test third-party framework internals | Test your domain rules and HTTP contracts |
