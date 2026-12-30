---
title: Workerd Isolate Safety, Compatibility, and Static Assets
summary: Keep V8 isolates free of per-request global mutation, register background work via ctx.waitUntil(), enable nodejs_compat cleanly, configure Static Assets, and type bindings with wrangler types.
kind: code
impact: high
tags: [cloudflare-workers, workerd, isolates, nodejs-compat]
applies_to: [cloudflare, workers, edge]
last_reviewed: "2026-12-30"
sources:
  - title: Cloudflare Workers Context Runtime API
    url: https://developers.cloudflare.com/workers/runtime-apis/context/
  - title: Cloudflare Workers Node.js Compatibility
    url: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
  - title: Cloudflare Workers Static Assets
    url: https://developers.cloudflare.com/workers/static-assets/
---

# Workerd Isolate Safety, Compatibility, and Static Assets

Cloudflare Workers reuse warm V8 isolates across requests, cancel dangling promises once a response finishes, and expose bindings exclusively through the per-request `env` object.

## Incorrect

```typescript
// Module-level mutable state leaks across tenants + floating promise silently aborted
let currentUserId: string | null = null;

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    currentUserId = request.headers.get('x-user-id');
    // Unawaited promise dies immediately when Response returns!
    fetch(env.AUDIT_WEBHOOK, { method: 'POST', body: currentUserId });
    const data = await loadTenantData(env, currentUserId);
    return Response.json({ user: currentUserId, data });
  },
};
```

Interleaved async requests overwrite `currentUserId` across tenants, `env: any` hides binding drift, and the unattached `fetch` is cancelled before completing.

## Correct

```typescript
// Run `npm exec --no -- wrangler types` to generate strict `Env` definitions from wrangler.jsonc
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const userId = await verifySessionUser(request, env);
    if (!userId) return Response.json({ error: 'unauthorized' }, { status: 401 });

    const data = await loadTenantData(env, userId);

    // Register background work with ctx.waitUntil and bound timeouts
    ctx.waitUntil(
      fetch(env.AUDIT_WEBHOOK, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId, path: new URL(request.url).pathname }),
        signal: AbortSignal.timeout(5_000),
      }).catch(err => console.error('audit_failed', { message: String(err) })),
    );

    return Response.json({ userId, data });
  },
} satisfies ExportedHandler<Env>;
```

Minimal `wrangler.jsonc` with `nodejs_compat`, Static Assets (`assets`), and generated types:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "api-worker",
  "main": "src/index.ts",
  "compatibility_date": "2026-01-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "run_worker_first": ["/api/*"]
  }
}
```

- Keep module-level constants strictly read-only (compiled regexes, static config schemas); never persist per-request I/O handles, `Request` objects, or tenant secrets in globals.
- Import Node built-ins using explicit `node:` specifiers (`node:crypto`, `node:buffer`) after enabling `nodejs_compat`.
- Prefer Workers Static Assets (`assets` binding) for new full-stack/SPA apps instead of legacy Workers Sites (`[site]`).

## Verification

- Run `npm exec --no -- wrangler types` and `npm exec --no -- tsc --noEmit` to confirm every `env.*` binding matches `wrangler.jsonc`.
- Test concurrent interleaved requests against two distinct tenant identities in `@cloudflare/vitest-pool-workers` and verify zero state bleed and completed `ctx.waitUntil()` tasks (`waitOnExecutionContext`).
