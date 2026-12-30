---
title: Architecture Patterns Reference
summary: Reference catalog mapping data access, domain logic, distributed system, communication, resilience, and observability patterns to their concrete forces, complexity, and non-goals.
kind: reference
impact: standard
tags: [architecture, patterns, reference]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: Microsoft Azure Well-Architected Framework
    url: https://learn.microsoft.com/en-us/azure/well-architected/what-is-well-architected-framework
---

# Architecture Patterns Reference

## Guidance

Use this catalog to compare architectural forces, default baselines, and complexity costs before adopting a pattern. Always validate interacting retry, ordering, idempotency, and consistency semantics when combining patterns across boundaries.

### Data Access Patterns

| Pattern | Role | Use When | Avoid When | Complexity |
|---|---|---|---|---|
| **Direct ORM / Active Record** | Direct typed persistence queries | Standard CRUD, single relational DB | Multi-source aggregates, complex domain invariants | Low |
| **Repository** | Persistence interface boundary | Multiple data sources, complex query encapsulation | Simple single-table CRUD | Medium |
| **Unit of Work** | Coordinates multi-entity atomic commit | Complex cross-entity domain transactions | Single-table writes | High |
| **Transactional Outbox** | Atomic DB write + async event relay | Reliable DB-to-queue publishing without dual-write loss | Single-store workflows with no external consumers | Medium |

### Domain Logic Patterns

| Pattern | Role | Use When | Avoid When | Complexity |
|---|---|---|---|---|
| **Transaction Script** | One cohesive procedure per use case | Thin business rules, CRUD workflows | Deep branching state machines | Low |
| **Domain Model** | Entities/value objects enforcing invariants | Rich business rules and state transitions | Straightforward data entry | Medium |
| **Full DDD** | Bounded contexts, aggregates, ubiquitous language | Complex multi-team domain with domain experts | Small teams or simple CRUD | High |

### Topology & Distributed Patterns

| Pattern | Role | Use When | Avoid When | Complexity |
|---|---|---|---|---|
| **Modular Monolith** | Single deployable with strict module boundaries | Default for 1–10 devs; clean evolution path | Proven divergent scaling + 10+ devs | Medium |
| **Microservices** | Independently deployed bounded services | Independent teams (>10), isolated scaling/fault needs | Small teams, shared DB tables | Very High |
| **Event-Driven** | Pub/sub async decoupling | Fan-out notifications, buffering spikes, async workflows | Workflows needing immediate read-after-write consistency | High |
| **CQRS** | Separate write model and read projections | Measured read/write throughput or shape divergence | Identical read/write shapes | High |
| **Saga** | Compensating multi-service transactions | Cross-service workflows without 2PC | Single relational DB where ACID works | High |

### Communication & Resilience Patterns

| Pattern | Role | Key Production Guardrail |
|---|---|---|
| **REST / HTTP** | Resource APIs, CDN caching, public clients | Idempotency keys on mutating retries; explicit pagination |
| **gRPC** | Strongly typed internal RPC & streaming | Per-call deadlines and health-checked load balancing |
| **SSE / WebSockets** | Server push (SSE) vs. bidirectional (WS) | Connection caps, heartbeats, reconnect jitter, backpressure |
| **Timeout + Jittered Retry** | Bound waits and recover transient faults | Enforce total deadline budget; retry only idempotent operations |
| **Circuit Breaker + Bulkhead** | Shed failing dependencies; isolate resource pools | Define explicit fallback or fail-fast behavior |
| **Rate Limiter** | Protect capacity under load or abuse | Return `429` with `Retry-After` and low-cardinality metrics |

See [pattern-selection.md](pattern-selection.md), [trade-off-analysis.md](trade-off-analysis.md), and [examples.md](examples.md).
