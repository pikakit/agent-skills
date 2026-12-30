---
name: perf-optimizer
description: "Measurement-first performance engineering for web, Node.js, databases, caching, and resource use. Use when latency, throughput, memory, or Core Web Vitals are the target. Do not use for speculative optimization without a measured baseline."
metadata:
  id: perf-optimizer
  schema_version: "2.0.0"
  type: knowledge
  category: quality
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["performance optimization","latency","throughput","Core Web Vitals","memory profile","CPU profiling","bundle size"]
  negative_triggers: ["no performance objective","style-only refactor","functional bug without performance evidence"]
  coordinates_with: [chrome-devtools, observability, test-architect]
  capabilities: ["establish performance baselines","identify bottlenecks","verify improvements and regressions"]
  platforms: [web, node]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Performance Optimizer

Eliminate measured latency, render, memory, and query bottlenecks using repeatable baselines, flamegraph/query attribution, single-variable edits, and before/after percentile comparisons.

## Core Invariant: Measure Before Optimizing

Never tune from intuition. Lock **one metric**, **one repeatable workload**, **one environment**, and **regression guardrails** (correctness, memory, error rate) before changing code. Compare distributions (`p50`/`p95`/`p99`), never a single run.

## Targets & Dominant Levers

### Frontend — Core Web Vitals & Critical Rendering Path
| Metric | Good Target | Dominant Levers |
|---|---|---|
| **LCP** | **≤ 2.5s** | Trim TTFB, preload hero media (`fetchpriority="high"`), cut render-blocking CSS/JS, never lazy-load above-the-fold LCP media |
| **INP** | **≤ 200ms** | Break long tasks (> 50ms), defer non-urgent updates (`startTransition`), batch DOM reads before writes, inspect CPU flamegraphs |
| **CLS** | **≤ 0.1** | Set explicit `width`/`height` or `aspect-ratio` on media/embeds, match fallback font metrics, animate `transform`/`opacity` only |
| **Bundle** | Project budget | Profile bundle treemap first, remove barrel imports, code-split heavy widgets, defer non-critical third-party scripts |

### Backend & Runtime Profiling
- **Database**: Run `EXPLAIN ANALYZE` before indexing; avoid `SELECT *`, fix N+1 loops via batch/eager loading, and use cursor/keyset pagination over deep `OFFSET`.
- **Pooling & Cache**: Bound DB connection pools; require explicit TTL, `maxmemory` eviction policy, and invalidation strategy on every Redis/in-memory cache.
- **Node.js**: Capture CPU flamegraphs and heap snapshots to isolate event-loop stalls, sync I/O, or memory leaks.

## Workflow

1. Define target metric, workload, environment, and regression bounds.
2. Capture a repeatable baseline (`p50`/`p95`/`p99` or CWV trace) and record raw output.
3. Isolate the dominant bottleneck, apply one bounded fix with a rollback path, and re-measure under the identical workload.
4. Revert if the gain is within noise or breaks any guardrail.

## LLM Red Flags

- Adding `useMemo`, `React.memo`, or Redis caching without a measured bottleneck baseline.
- Claiming unmeasured speedups ("3x faster", "50% smaller") or reporting single-run averages instead of tail percentiles.
- Applying `loading="lazy"` to the above-the-fold LCP hero image.
- Adding caches without TTL, `maxmemory` policy, or write invalidation.
- Running `OFFSET 100000` pagination, `SELECT *`, or DB queries inside loops.

## Resource Map (6 Rules)

Load only the rules matching the measured bottleneck; compact index in [AGENTS.md](AGENTS.md).

| Area | Rules |
|---|---|
| **Queries & Pools** | [query-opt](rules/backend-patterns-database-query-optimization.md), [n-1-fix](rules/backend-patterns-n-1-query-detection-fix.md), [pagination](rules/backend-patterns-pagination-patterns.md), [pooling](rules/backend-patterns-connection-pooling.md) |
| **Cache & Anti-Patterns** | [redis-cache](rules/backend-patterns-redis-caching-patterns.md), [anti-patterns](rules/backend-patterns-anti-patterns.md) |

## Boundaries

- Route browser traces/CWV capture to `chrome-devtools`, production telemetry to `observability`, Next.js RSC/bundle work to `nextjs-pro`, and benchmark harnesses to `test-architect`.
