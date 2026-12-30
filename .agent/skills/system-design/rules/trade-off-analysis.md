---
title: Trade-off Analysis and ADR
summary: Document consequential architectural choices in sequentially numbered ADRs with viable alternatives, honest concessions, distributed failure mitigations, and measurable revisit triggers.
kind: decision
impact: high
tags: [architecture, adr, trade-offs]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: Google Cloud Architecture Decision Records
    url: https://cloud.google.com/architecture/architecture-decision-records
  - title: Microsoft Azure Well-Architected Architecture Decision Records
    url: https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record
---

# Trade-off Analysis and ADR

## Decision

Record every consequential architecture decision in an immutable, sequentially numbered Architecture Decision Record (ADR) stored alongside the repository (for example, `docs/architecture/adr-NNN-slug.md`). Supersede outdated decisions with a new ADR rather than rewriting history.

## Use When

- Choosing between meaningful architectural alternatives with long-lived consequences, cross-team impact, persistent data/API lock-in, or non-trivial reversal cost.
- Establishing shared invariants across persistence, messaging, tenancy, security boundaries, or deployment topology.

## Avoid When

- Applying ADR ceremony to easily reversed local refactors or obvious single-option bug fixes.
- Concealing unverified opinions behind invented numeric weights that lack defined measurement units.

## Trade-offs

| Axis | Tension |
|---|---|
| **Simplicity ↔ Flexibility** | Minimal topologies ship and debug faster; extensible abstractions add cognitive and operational overhead |
| **Consistency ↔ Availability** | Strong ACID consistency bounds partition availability; eventual consistency demands idempotency and conflict resolution |
| **Build ↔ Buy** | Custom components grant control at ongoing maintenance cost; managed services accelerate delivery with vendor/cost coupling |
| **Monolith ↔ Microservices** | Monoliths simplify deploys and transactions; microservices enable independent scaling/teams at steep operational cost |

### Standard ADR Template

```markdown
# ADR-NNN: [Concise Decision Title]

## Status
Proposed | Accepted | Deprecated | Superseded by ADR-YYY

## Context
- Problem & measurable constraints (load, latency, team, compliance, budget)

## Options Considered
| Option | Strengths | Risks / Costs | Reversibility |
|---|---|---|---|
| Option A (Baseline) | ... | ... | High / Med / Low |
| Option B | ... | ... | High / Med / Low |

## Decision
Chosen option and concrete rationale tied to observed constraints.

## Trade-offs Accepted
- Concessions explicitly accepted and why they fit current scale.

## Consequences & Mitigations
- Positive outcomes, negative operational/failure risks, rollback boundary, and mitigations.

## Revisit Trigger
- Measurable threshold (QPS, team size, latency, cost) that reopens this decision.
```

## Verification

Confirm every evaluated option was realistic enough for fair comparison, criteria trace directly to documented requirements, capacity/cost claims cite assumptions, failure modes (idempotency, backpressure, rollback, security) are addressed, and a concrete revisit trigger is stated. See [context-discovery.md](context-discovery.md) and [pattern-selection.md](pattern-selection.md).
