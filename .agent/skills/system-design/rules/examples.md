---
title: Architecture Examples
summary: Illustrative MVP, SaaS, and Enterprise topology progressions showing explicit trade-offs, operational budgets, and measurable migration triggers rather than one-size-fits-all templates.
kind: reference
impact: standard
tags: [architecture, examples, evolution]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: Google Cloud Architecture Framework
    url: https://cloud.google.com/architecture/framework
---

# Architecture Examples

## Guidance

Treat these three tier progressions as comparison prompts showing how topology, operational overhead, and migration triggers scale with measured load and team size. Never copy a vendor, database, or service boundary without verifying project requirements and recalculating capacity in an ADR.

### Example 1: MVP E-Commerce (Solo / 1–2 Developers, < 1K Users)

| Dimension | Choice | Rationale |
|---|---|---|
| **Topology** | Monolith (full-stack web app) | Zero distributed coordination overhead; single deploy |
| **Data** | Managed PostgreSQL + direct ORM | ACID order/inventory integrity without extra abstraction |
| **Payments** | Hosted checkout (e.g., Stripe Checkout) | Minimizes PCI scope; idempotent webhook reconciliation |
| **Trade-offs Accepted** | Coupled scaling, minimal indirection | Appropriate for < 1K users and rapid iteration |
| **Migration Triggers** | Extract async workers when background jobs exceed request timeouts; add module seams when team grows past 3 |

### Example 2: Multi-Domain SaaS (5–10 Developers, 1K–100K Users)

| Dimension | Choice | Rationale |
|---|---|---|
| **Topology** | Modular Monolith | Clear domain module boundaries with single ACID deployable |
| **Data & Async** | PostgreSQL + Redis + transactional outbox + job queue | Strong consistency on core writes; reliable background delivery |
| **Boundaries** | Internal module interfaces, idempotent webhook handlers, per-dependency timeouts | Prevents cross-module table coupling and cascading stalls |
| **Observability** | Structured logs, OpenTelemetry traces, SLO burn-rate alerts | Fast root-cause isolation across API + worker hops |
| **Trade-offs Accepted** | Shared release cadence across modules | Avoids microservices ops tax while team < 10 |
| **Migration Triggers** | Extract an isolated service only when one module proves divergent scaling/compliance needs and has a dedicated owning team |

### Example 3: Enterprise Platform (10+ Developers, 100K+ Users, 24/7 SLA)

| Dimension | Choice | Rationale |
|---|---|---|
| **Topology** | Selective Microservices behind an API Gateway | Independent team deployment, fault isolation, and scaling |
| **Data & Messaging** | Service-owned databases + partitioned event log (e.g., Kafka) + outbox | Prevents shared-database coupling; supports event replay and analytics |
| **Resilience** | Multi-AZ failover, strict timeouts, circuit breakers, bulkheads, backpressure | Contains single-dependency outages without retry storms |
| **Operations** | GitOps/canary rollouts, centralized secrets manager, distributed OTel tracing | Required operational floor to run distributed services safely |
| **Trade-offs Accepted** | Higher infrastructure cost, eventual consistency across service boundaries | Justified by independent team velocity and fault-isolation SLA |

### Cross-Tier Comparison

| Aspect | MVP | SaaS | Enterprise |
|---|---|---|---|
| **Complexity & Ops Toil** | Low | Moderate | High |
| **Consistency Default** | Single-DB ACID | Single-DB ACID + Outbox | Per-service ACID + Eventual |
| **Release & Rollback** | Atomic revert | Blue-green / expand-contract | Canary + automated abort |

See [context-discovery.md](context-discovery.md), [pattern-selection.md](pattern-selection.md), and [trade-off-analysis.md](trade-off-analysis.md).
