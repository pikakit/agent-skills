# Cloudflare Workers Agent Rules

> Generated from 4 source rules for cloudflare-workers v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | code | [Cloudflare D1 Batch Transactions, Parameter Limits, and Migrations](rules/d1-batch-and-migrations.md) | Execute atomic D1 writes via env.DB.batch() instead of interactive BEGIN/COMMIT, chunk statements under the 100-bound-parameter limit, bind all values with ?, and preserve local/remote migration parit |
| high | code | [Durable Objects with SQLite Storage and Hibernatable WebSockets](rules/durable-objects-sqlite-ws.md) | Use SQLite-backed Durable Objects (new_sqlite_classes), Hibernatable WebSockets with serializeAttachment, narrow blockConcurrencyWhile blocks without network I/O, and idempotent alarms. |
| high | code | [Workerd Isolate Safety, Compatibility, and Static Assets](rules/workerd-isolate-and-compat.md) | Keep V8 isolates free of per-request global mutation, register background work via ctx.waitUntil(), enable nodejs_compat cleanly, configure Static Assets, and type bindings with wrangler types. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Cloudflare KV, R2, and Queues Binding Semantics](rules/kv-r2-queues-bindings.md) | Respect KV's 60-second eventual consistency and 1 write/sec per key limit, use R2 conditional writes and streaming, and design idempotent Queues consumers with explicit ack/retry and DLQs. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
