---
title: Node.js Service Boundaries
summary: Separate HTTP transport controllers, framework-agnostic domain services, and repository adapters with unidirectional dependencies and explicit manual DI scaled to service size.
kind: reference
impact: high
tags: [nodejs, architecture, boundaries, di]
applies_to: [nodejs, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Modules Documentation
    url: https://nodejs.org/api/modules.html
---

# Node.js Service Boundaries

## Guidance

### 1. Layered Request Flow (Unidirectional Dependencies)

```text
Controller / Route (HTTP status, headers, boundary schema validation)
  └─▶ Service (framework-agnostic business rules — zero req/res objects)
        └─▶ Repository / Adapter (Drizzle, Prisma, external HTTP clients)
```

Dependencies point strictly inward (`Controller → Service → Repository`); circular imports signal misplaced responsibilities.

### 2. Typed Port & Manual Composition Root

Keep repositories behind narrow TypeScript interfaces so services test cleanly without booting HTTP or databases:

```typescript
// services/user.service.ts
export interface UserStore {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(data: { email: string; name: string }): Promise<User>;
}

export class UserService {
  private readonly store: UserStore;

  constructor(store: UserStore) {
    this.store = store;
  }

  async getUser(id: string): Promise<User> {
    const user = await this.store.findById(id);
    if (!user) throw new NotFoundError('User');
    return user;
  }

  async createUser(data: { email: string; name: string }): Promise<User> {
    if (await this.store.findByEmail(data.email)) {
      throw new ConflictError('Email already registered');
    }
    return this.store.create(data);
  }
}
```

Wire concrete implementations once in a composition root (`src/container.ts` or `src/app.ts`) and inject them into route builders (`registerUserRoutes(app, userService)`).

### 3. Right-Sizing Architecture

| Service Size | Recommended Layout |
|---|---|
| Script / CLI | Single entry module + pure helper modules |
| Small API (< 5 routes) | Routes + domain service functions (skip empty repo wrappers) |
| Medium service (5–20 routes) | Feature folders (`users/{routes,service,repository}.ts`) + manual DI |
| Large multi-team platform | Modular NestJS or workspace packages with strict boundary exports |

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Pass `FastifyRequest`/`Context` into domain services | Extract validated DTOs in routes before calling services |
| Embed business rules and SQL inside route handlers | Delegate domain rules to services and SQL to repositories |
| Create god services (>500 lines spanning domains) | Partition by domain boundary (`users`, `billing`, `orders`) |
| Over-abstract trivial 2-route utilities | Add layers only when complexity or testability warrants them |
