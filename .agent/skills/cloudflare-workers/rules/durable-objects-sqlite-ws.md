---
title: Durable Objects with SQLite Storage and Hibernatable WebSockets
summary: Use SQLite-backed Durable Objects (new_sqlite_classes), Hibernatable WebSockets with serializeAttachment, narrow blockConcurrencyWhile blocks without network I/O, and idempotent alarms.
kind: code
impact: high
tags: [cloudflare-workers, durable-objects, sqlite, websockets]
applies_to: [cloudflare, workers, edge]
last_reviewed: "2026-12-30"
sources:
  - title: Durable Objects SQLite Storage API
    url: https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
  - title: Durable Objects WebSockets Best Practices
    url: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
  - title: Rules of Durable Objects
    url: https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
---

# Durable Objects with SQLite Storage and Hibernatable WebSockets

Use SQLite-backed Durable Objects (`new_sqlite_classes` in `wrangler.jsonc` migrations) for strong per-entity consistency, coordination, and WebSocket rooms.

## Incorrect

```typescript
// Legacy ws.accept() prevents hibernation + network I/O inside blockConcurrencyWhile stalls DO
export class ChatRoom extends DurableObject<Env> {
  sockets = new Set<WebSocket>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      // BAD: external network fetch blocks EVERY request to this DO and risks deadlock
      const config = await fetch('https://config.internal/room').then(r => r.json());
      this.ctx.storage.put('config', config);
    });
  }

  async fetch(): Promise<Response> {
    const pair = new WebSocketPair();
    pair[1].accept(); // BAD: keeps DO billed in memory while idle; lost on eviction
    this.sockets.add(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}
```

Legacy `ws.accept()` bills continuous duration while idle and drops in-memory socket state on hibernation/eviction; external I/O inside `blockConcurrencyWhile` queues all callers and can deadlock on reentrant DO calls.

## Correct

```typescript
import { DurableObject } from 'cloudflare:workers';

interface SocketMeta {
  userId: string;
}

export class ChatRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keep blockConcurrencyWhile strictly local and fast (schema init only, no network I/O)
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get('x-user-id');
    if (!userId) return new Response('Unauthorized', { status: 401 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // Hibernatable WebSocket: DO sleeps when idle without dropping client connections
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId } satisfies SocketMeta);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = ws.deserializeAttachment() as SocketMeta | null;
    if (!meta || typeof message !== 'string' || message.length > 4_000) return;

    this.ctx.storage.sql.exec(
      'INSERT INTO messages (user_id, body, created_at) VALUES (?, ?, ?)',
      meta.userId,
      message,
      Date.now(),
    );

    for (const peer of this.ctx.getWebSockets()) {
      peer.send(JSON.stringify({ userId: meta.userId, body: message }));
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    ws.close(code, reason);
  }

  async alarm(): Promise<void> {
    // Alarms have at-least-once delivery: make cleanup strictly idempotent
    const cutoff = Date.now() - 7 * 86_400_000;
    this.ctx.storage.sql.exec('DELETE FROM messages WHERE created_at < ?', cutoff);
  }
}
```

In `wrangler.jsonc`, declare SQLite storage on initial migration (`new_sqlite_classes`, not `new_classes`):

```jsonc
{
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["ChatRoom"] }]
}
```

## Verification

- Test SQLite persistence across DO restarts, WebSocket hibernation recovery (`ctx.getWebSockets()` + `deserializeAttachment()`), and duplicate `alarm()` invocations in `@cloudflare/vitest-pool-workers`.
- Confirm `wrangler.jsonc` uses `new_sqlite_classes` and zero `fetch()` calls occur inside `blockConcurrencyWhile`.
