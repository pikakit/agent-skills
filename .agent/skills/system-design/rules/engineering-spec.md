---
title: Architecture Decision Gate
summary: Require quantified constraints, simplest-baseline comparisons, failure/backpressure/idempotency analysis, explicit reversibility and rollback plans, and reviewable ADRs before committing architecture changes.
kind: process
impact: high
tags: [architecture, adr, resilience, verification]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: Google Cloud Architecture Framework
    url: https://cloud.google.com/architecture/framework
---

# Architecture Decision Gate

## Preconditions

- Name the decision owner, stakeholders, scope, deadline, and measurable review trigger.
- Record functional requirements, quality attributes (availability, p99 latency, RPO/RTO), measured scale assumptions, security/compliance obligations, budget, and team ownership constraints.
- List unknowns capable of invalidating candidate designs before selecting technologies.

## Procedure

1. Model components, data ownership, trust boundaries, synchronous vs. asynchronous flows, and failure domains.
2. Establish the simplest viable baseline (preferring modular monolith and single-store ACID before distributed splits) alongside at least one concrete alternative.
3. Compare all options using identical measurable criteria grounded in evidence rather than fabricated numeric scores.
4. Stress-test overload, dependency outage, partial write/dual-write failures (idempotency and transactional outbox), single points of failure, backpressure, circuit breaking, security abuse, operability, and cost.
5. Document the decision, rejected options, accepted concessions, observability, migration steps, rollback boundary, and revisit trigger in an ADR.
6. Validate the highest-risk assumption via prototype, benchmark, failure drill, or verified reference documentation.

## Rollback

Define the last reversible point, expand-contract data compatibility path, traffic switch, and accountable owner before implementation begins. If a decision is effectively irreversible (data model split, external contract, vendor lock-in), require explicit stakeholder approval and a containment plan.

## Exit Gate

Pass only when every component traces to a concrete requirement, distributed failure modes have explicit mitigations and owners, capacity and cost estimates state their assumptions, observability and rollback are specified, and the ADR is reviewable by engineers outside the original discussion.
