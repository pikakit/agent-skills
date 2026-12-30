---
title: Architecture Pattern Selection
summary: Adopt architectural patterns only to solve a named measured constraint that a simpler baseline cannot meet, verifying team ownership, operational cost, and new failure modes before introducing complexity.
kind: decision
impact: high
tags: [architecture, patterns, trade-offs]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: Google Cloud Architecture Framework
    url: https://cloud.google.com/architecture/framework
---

# Architecture Pattern Selection

## Decision

Adopt an architectural pattern only to solve a named, measured problem that the simplest viable baseline cannot satisfy. Document the motivating evidence, newly introduced failure modes, operational ownership cost, and removal or evolution path.

## Use When

- **Repository / Unit of Work:** Multiple persistence sources or complex transactional aggregates genuinely benefit from decoupling beyond direct ORM access.
- **Modular Monolith:** Default starting topology for teams of 1–10 engineers needing clear module boundaries without distributed network failure modes.
- **Microservices:** *All three* hold simultaneously—proven independent scaling/isolation profiles, clear bounded contexts, and > 10 engineers with mature CI/CD and observability.
- **Async Queue / Event-Driven (with Outbox):** Workloads require buffering traffic spikes, background execution, or decoupled consumers and can tolerate eventual consistency with idempotent handlers.
- **CQRS / Read Replicas:** Measured read/write contention or divergent query projections cannot be solved with proper relational indexing alone.

## Avoid When

- Splitting into microservices "in case we scale someday" with a small team or shared mutable tables.
- Adopting Event Sourcing purely for an audit trail when an append-only audit table on a relational DB suffices.
- Wrapping single-table CRUD behind Clean/Hexagonal boilerplate layers or speculative GraphQL gateways for a single client.
- Adding distributed queues, caches, or retries without idempotency keys, timeout budgets, backpressure, and invalidation ownership.

## Trade-offs

Every pattern shifts complexity rather than eliminating it:

| Anti-Pattern Signal | Simpler Default | Complexity Accepted When Adopted |
|---|---|---|
| Premature microservices | Modular monolith | Network latency, partial failures, distributed tracing, deployment coordination |
| Unbounded dual writes | Single DB ACID transaction | Transactional outbox, consumer deduplication, eventual consistency |
| Speculative CQRS | Indexed relational queries | Projection lag, dual-schema evolution, replay operations |
| Caching without bounds | Direct indexed reads | Stale reads, stampede protection, invalidation bugs |

### Message Broker Selection Quick Guide

| Factor | Redis / BullMQ | RabbitMQ | Kafka |
|---|---|---|---|
| **Best fit** | Background jobs (< 10K msg/s) | Complex routing, task queues | High-throughput event logs, replay |
| **Ordering** | Per queue | Per queue | Per partition |
| **Replay** | No | No | Yes (retained log) |
| **Ops cost** | Low | Medium | High |

## Verification

Confirm the motivating bottleneck with measurements or tests, inject the newly introduced failure modes (broker outage, duplicate delivery, cache miss storm, timeout), verify observability and rollback procedures, and record the choice in [trade-off-analysis.md](trade-off-analysis.md).
