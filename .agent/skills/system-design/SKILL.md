---
name: system-design
description: This skill should be used when the user asks to design a system, compare architecture options, document an ADR, or plan architectural evolution.
metadata:
  id: system-design
  schema_version: "2.0.0"
  type: knowledge
  category: architecture
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["design a software system", "compare architecture options", "write an architecture decision record", "plan system evolution"]
  negative_triggers: ["implement a local code change", "choose an API endpoint shape", "debug a single production incident"]
  coordinates_with: [api-architect, data-modeler, cicd-pipeline, observability]
  capabilities: ["requirements discovery", "trade-off analysis", "architecture decision records", "evolution planning"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# System Design

Derive architecture from measured requirements, explicit failure modes, operational budgets, and team ownership. Start with the simplest reversible topology that satisfies current requirements, and evolve only when concrete triggers fire.

## Workflow

Inspect existing architecture, runtime constraints, and dependencies in the repository first; ask only for unobservable business, compliance, or scale requirements.

1. **Discover Context**: Quantify current vs. 12-month load (QPS, payload/storage size, p99 latency, availability SLA), team size, compliance, and cost bounds.
2. **Map Boundaries**: Define data ownership, trust zones, synchronous vs. asynchronous edges, consistency guarantees, and failure domains.
3. **Compare Viable Options**: Evaluate at least two realistic designs—always including the simplest baseline (typically a modular monolith)—against identical criteria.
4. **Harden Distributed Edges**: Specify idempotency keys, transactional outbox/inbox for dual-write boundaries, timeouts, jittered retries, circuit breakers, backpressure, and graceful degradation.
5. **Record an ADR**: Document context, options, decision, accepted concessions, rollback/last-reversible-point, observability, and measurable revisit triggers.

## LLM Red Flags

- Recommending microservices for a small team (< 10 engineers) or unvalidated domain boundaries instead of a modular monolith with clean internal modules.
- Sizing infrastructure from unmeasured guesses ("millions of users") without explicit QPS, storage, p99 latency, and monthly cost calculations.
- Dual-writing a database and an external queue/API without a transactional outbox or idempotency keys (guarantees lost or duplicated state on partial failure).
- Omitting single-point-of-failure analysis, downstream timeouts, backpressure, bulkheads, or retry budgets (turns minor brownouts into cascading retry storms).
- Introducing Event Sourcing, CQRS, or distributed Sagas when a single ACID relational transaction plus an append-only audit table suffices.
- Masking unverified assumptions behind invented weighted scoring tables in ADRs.

## Routing

| Concern | Read |
|---|---|
| Requirements & constraints discovery | [rules/context-discovery.md](rules/context-discovery.md) |
| Architecture pattern selection | [rules/pattern-selection.md](rules/pattern-selection.md) |
| Option & trade-off matrix + ADR template | [rules/trade-off-analysis.md](rules/trade-off-analysis.md) |
| Pattern reference catalog | [rules/patterns-reference.md](rules/patterns-reference.md) |
| Worked architecture examples | [rules/examples.md](rules/examples.md) |
| Cross-cutting architecture decision gate | [rules/engineering-spec.md](rules/engineering-spec.md) |
| Compiled rule manifest | [AGENTS.md](AGENTS.md) |
