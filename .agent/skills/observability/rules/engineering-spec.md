---
title: Telemetry Rollout Gate
summary: Enforce OTel semantic conventions, low-cardinality metric labels, W3C traceparent async propagation, serverless forceFlush shutdown, pre-export PII redaction, and SLO burn-rate alerts with non-blocking failure handling.
kind: process
impact: high
tags: [opentelemetry, telemetry, slo, cardinality, rollout]
applies_to: [observability]
last_reviewed: "2026-12-30"
sources:
  - title: OpenTelemetry Specification
    url: https://opentelemetry.io/docs/specs/otel/
  - title: OpenTelemetry Semantic Conventions
    url: https://opentelemetry.io/docs/specs/semconv/
  - title: W3C Trace Context Specification
    url: https://www.w3.org/TR/trace-context/
  - title: Prometheus Instrumentation Best Practices
    url: https://prometheus.io/docs/practices/instrumentation/
  - title: Prometheus Alerting Best Practices
    url: https://prometheus.io/docs/practices/alerting/
---

# Telemetry Rollout Gate

## Preconditions

- Define user-facing SLIs/SLOs, diagnostic questions, telemetry owners, cost/cardinality budgets, and retention policy.
- Classify secrets, credentials, and personal data that must be dropped or redacted prior to export.
- Confirm runtime lifecycle constraints (long-lived service vs. Next.js `instrumentation.ts` vs. serverless/edge freeze behavior).

## Procedure

1. Configure stable `Resource` identity (`service.name`, `service.version`, `deployment.environment.name`) and adopt OpenTelemetry Semantic Conventions across metrics, traces, and structured logs.
2. Instrument trust and I/O boundaries first (HTTP ingress/egress, database clients, caches, message queues) and correlate logs with `trace_id` and `span_id`.
3. Enforce strict metric label cardinality bounds—use parameterized route templates (`http.route`), never `userId`, `requestId`, or raw URLs on metric series.
4. Propagate W3C `traceparent`/`tracestate` across trusted HTTP and async queue boundaries (using Span Links for batch consumers) while validating/filtering untrusted incoming baggage.
5. Configure bounded batch queues, export timeouts, pre-export PII/secret redaction processors, appropriate head/tail sampling, and explicit `forceFlush()`/`shutdown()` hooks for serverless or graceful exit.
6. Define multi-window SLO burn-rate alerts tied to user impact and test exporter outage, overload, malformed trace headers, and shutdown flushing.
7. Roll out progressively while comparing CPU, memory, latency, drop rates, and cardinality against agreed budgets.

## Rollback

Disable or throttle new instrumentation via runtime configuration/sampling ratio and restore the previous collector pipeline while preserving application availability. Never silently discard legally required audit trails without owner approval.

## Exit Gate

Pass only when traces, metrics, and logs arrive correlated with accurate service identity, async hops preserve context, prohibited secrets/PII are absent, metric cardinality and runtime overhead remain within budget, controlled fault tests trigger SLO alerts, and exporter failure cannot degrade application availability.
