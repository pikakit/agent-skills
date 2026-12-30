---
title: Node.js Async, AbortSignal, Streams, and Pooled Workers
summary: Bound all outbound I/O with AbortSignal.timeout() and AbortSignal.any(), stream large payloads, monitor event-loop delay, and run CPU work in a bounded reusable worker pool instead of per-request new Worker().
kind: reference
impact: high
tags: [nodejs, async, cancellation, worker-threads, streams]
applies_to: [nodejs, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Overview of Blocking vs Non-Blocking
    url: https://nodejs.org/en/learn/asynchronous-work/overview-of-blocking-vs-non-blocking
  - title: Node.js Global AbortSignal API
    url: https://nodejs.org/api/globals.html
  - title: Node.js Worker Threads Documentation
    url: https://nodejs.org/api/worker_threads.html
---

# Node.js Async, AbortSignal, Streams, and Pooled Workers

## Guidance

### 1. Promise Composition Selection

| Pattern | Use When |
|---|---|
| `async/await` | Sequential steps with data dependency |
| `Promise.all` | Independent parallel calls where all must succeed (cap concurrency for large batches) |
| `Promise.allSettled` | Best-effort fan-out (notifications, multi-sink telemetry) where partial failure is acceptable |
| `Promise.any` | First successful response across redundant mirrors |

### 2. Modern Cancellation and Timeouts (`AbortSignal.timeout` + `AbortSignal.any`)

Avoid manual `setTimeout` + `AbortController` boilerplate and combine client disconnect signals with hard server deadlines:

```typescript
export async function fetchWithDeadline<T>(
  url: string,
  requestSignal?: AbortSignal,
  timeoutMs = 5_000,
): Promise<T> {
  const signal = requestSignal
    ? AbortSignal.any([requestSignal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Upstream HTTP ${response.status}`);
  return (await response.json()) as T;
}
```

### 3. Streams for Large Payloads

Never buffer gigabyte files or full DB exports into RAM (`fs.readFile` / array accumulation):

```typescript
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export async function processCsvLines(filePath: string, onLine: (line: string) => Promise<void>) {
  const rl = createInterface({ input: createReadStream(filePath), crlfDelay: Infinity });
  for await (const line of rl) {
    await onLine(line); // Backpressure-aware constant memory
  }
}
```

### 4. Pooled Worker Threads for CPU-Bound Work (Never Per-Request `new Worker()`)

Spawning `new Worker()` inside an HTTP route allocates a brand-new V8 isolate per request, causing memory exhaustion and severe latency spikes under load. Always create a **bounded worker pool** once at startup (e.g., `piscina` or a fixed pool sized to `Math.max(1, availableParallelism() - 1)`) and pass `signal` + `maxQueue` limits:

```typescript
import { availableParallelism } from 'node:os';
import Piscina from 'piscina';

export const cpuPool = new Piscina({
  filename: new URL('./workers/hash-worker.js', import.meta.url).href,
  minThreads: 1,
  maxThreads: Math.max(1, availableParallelism() - 1),
  maxQueue: 200, // Shed load with backpressure instead of OOM
});

// Route handler delegates to the bounded pool with cancellation:
// const hash = await cpuPool.run(payload, { signal });
// On SIGTERM: await cpuPool.destroy();
```

### 5. Event-Loop Monitoring and Anti-Patterns

Monitor lag in production via `monitorEventLoopDelay({ resolution: 20 })` from `node:perf_hooks`.

| Don't | Do |
|---|---|
| `fs.readFileSync` / heavy sync crypto on request paths | `node:fs/promises` and bounded worker pools |
| `new Worker()` inside every request handler | Reusable bounded pool (`Piscina` / fixed pool) with `maxQueue` |
| Un-timeouted `fetch(url)` | `AbortSignal.any([reqSignal, AbortSignal.timeout(ms)])` |
| Unbounded `Promise.all(10000Items.map(...))` | Bounded concurrency queue/semaphore |
