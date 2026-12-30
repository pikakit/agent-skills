---
title: Architecture Context Discovery
summary: Gather quantified scale, team ownership, timeline, domain complexity, and NFR targets from observed repo context and targeted stakeholder discovery before proposing any topology.
kind: process
impact: high
tags: [architecture, requirements, discovery]
applies_to: [system-design]
last_reviewed: "2026-12-30"
sources:
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
  - title: Microsoft Azure Well-Architected Framework
    url: https://learn.microsoft.com/en-us/azure/well-architected/what-is-well-architected-framework
---

# Architecture Context Discovery

## Preconditions

- Inspect existing repository code, deployment manifests, and data stores before asking questions.
- Name the decision, owner, stakeholders, deadline, and consequence of delay.
- Separate observed facts, back-of-the-envelope estimates, assumptions, and open unknowns.

## Procedure

1. Capture critical user journeys, business invariants, and compliance/residency obligations (GDPR, HIPAA, PCI, audit retention).
2. Quantify current and 12-month load ranges: active users, peak QPS, data volume/growth, p99 latency, availability SLA, RPO/RTO, and consistency needs.
3. Assess team size, co-location, operational maturity, cloud budget, and delivery horizon.
4. Classify project tier to bound complexity appropriately:

| Dimension | MVP | SaaS | Enterprise |
|---|---|---|---|
| **Scale** | < 1K users | 1K–100K users | 100K+ users |
| **Team** | Solo / 1–2 | 2–10 | 10+ |
| **Topology** | Simple monolith | Modular monolith | Selective distributed services |
| **Data** | Single relational DB | PostgreSQL + Redis | Polyglot where measured |
| **Observability** | Structured logs + health | Logs + metrics + traces | Full OTel + SLO burn-rate alerts |

5. Emit a concise **Architecture Context Summary** (constraints, NFR targets, unknowns with owners, and recommended tier) before advancing to [pattern-selection.md](pattern-selection.md).

## Rollback

Discovery is read-only. Reopen the context summary whenever measured production data or stakeholder decisions invalidate an assumption, preserving superseded assumptions for ADR traceability.

## Exit Gate

Pass when every candidate architecture can be evaluated against identical quantified requirements, repo-observable facts are verified, and high-impact unknowns have explicit owners and validation experiments.
