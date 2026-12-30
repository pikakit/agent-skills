---
name: observability
description: This skill should be used when the user asks to instrument a service, design telemetry, correlate logs and traces, or define service-level alerting.
metadata:
  id: observability
  schema_version: "2.0.0"
  type: knowledge
  category: operations
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["instrument a service with OpenTelemetry", "design logs metrics and traces", "define service-level alerts"]
  negative_triggers: ["provision a server", "optimize code without measurements", "inspect a single local exception"]
  coordinates_with: [server-ops, perf-optimizer, cicd-pipeline]
  capabilities: ["telemetry architecture", "instrumentation planning", "sampling design", "signal verification"]
  platforms: [linux, macos, windows, cloud]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Observability

Instrument services around concrete diagnostic questions and user-facing SLOs using OpenTelemetry semantic conventions, strict cardinality hygiene, end-to-end context propagation, and pre-export PII redaction.

## Production Telemetry Invariants

1. **Cardinality Discipline**: Keep metric labels strictly low-cardinality (`http.route`, `http.response.status_code`, `service.name`). Never place `userId`, `requestId`, `sessionId`, `email`, or raw unparameterized URLs on Prometheus/OTLP metrics—attach high-cardinality identifiers only to trace spans and structured logs.
2. **OTel Semantic Conventions**: Use official OpenTelemetry attribute names (`service.name`, `service.version`, `deployment.environment.name`, `http.request.method`, `http.route`, `db.system.name`) so dashboards and collectors correlate signals without custom glue.
3. **Serverless & Lifecycle Flushing**: In Next.js (`instrumentation.ts`), AWS Lambda, Cloudflare Workers, or short-lived jobs, flush exporters (`forceFlush()` / `shutdown()` / `waitUntil`) before container freeze or process exit so buffered spans and metrics are never silently dropped.
4. **Async & Queue Propagation**: Inject and extract W3C `traceparent`/`tracestate` across HTTP boundaries and async message headers (queues, webhooks, cron triggers); use **Span Links** for fan-in/batch consumers instead of breaking parent-child causality.
5. **SLO Multi-Window Burn-Rate Alerts**: Page humans on user-impacting SLO error-budget burn (fast high-burn pages, slow low-burn tickets)—not raw CPU spikes or isolated single-request 500s.
6. **Redaction Before Export**: Scrub credentials, cookies, `Authorization` headers, tokens, payment fields, and raw PII at SDK/collector processors before telemetry leaves the trust boundary.

## Workflow

1. Define critical user journeys, SLIs/SLOs, and the diagnostic questions telemetry must answer.
2. Inventory existing signals, label cardinality budgets, and sensitive data classes.
3. Configure stable `Resource` attributes and boundary auto-instrumentation (ingress, egress, DB, queues) before adding targeted custom spans/metrics.
4. Wire trace-to-log correlation (`trace_id`, `span_id`), bounded queues/timeouts, sampling (head + tail where supported), and non-blocking exporter failure behavior.
5. Verify delivery, context propagation across async hops, redaction, shutdown flush, and alert firing under a controlled fault.

## LLM Red Flags

- Adding `user_id`, `order_id`, `ip`, or raw `req.url` as Prometheus/OTel metric labels (explodes series cardinality, OOMs scrapers, and spikes billing).
- Registering OTel inside a Next.js route handler instead of `instrumentation.ts` (`register()`), or exiting serverless handlers without `forceFlush()`/`waitUntil`.
- Dropping W3C `traceparent` across background job queues or webhooks, severing distributed traces into orphan spans.
- Logging raw request headers, bodies, JWTs, or user PII into span attributes or JSON logs without redaction processors.
- Alerting on noisy host metrics (CPU > 80%) instead of user-facing SLO multi-window burn rates.
- Letting a broken OTLP collector block or crash application request paths via unbounded export queues or missing timeouts.

## Boundaries & Resources

Route host/process supervision to `server-ops`, profiling/CWV optimization to `perf-optimizer`, and release gates to `cicd-pipeline`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Cardinality budgets, flushing, redaction, rollout/rollback, and exit gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
