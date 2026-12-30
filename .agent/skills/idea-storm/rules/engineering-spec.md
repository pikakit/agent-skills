---
title: Idea Storming and Requirements Discovery Gate
summary: Triage ambiguities into blocking one-way forks vs reversible defaults, ask at most 1-3 option-backed questions, evaluate viable alternatives with explicit non-goals, and hand off consensus decisions.
kind: process
impact: high
tags: [ideation, requirements, discovery, trade-offs, release-gate]
applies_to: [idea-storm]
last_reviewed: "2026-12-30"
sources:
  - title: Google Cloud Architecture Decision Records
    url: https://cloud.google.com/architecture/architecture-decision-records
  - title: Microsoft Azure Well-Architected Architecture Decision Records
    url: https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record
---

# Idea Storming and Requirements Discovery Gate

## Preconditions

- Inspect observable repository context and user constraints first so discovery never asks for facts already present in source or configuration.
- Separate confirmed facts, reversible assumptions, and irreversible architectural or product forks.
- Confirm target outcome, risk boundaries, and decision owner before presenting alternatives.

## Procedure

1. Classify every open ambiguity as either a blocking one-way door (schema, auth, public contract, compliance, vendor lock-in) or a reversible default.
2. Formulate at most 1–3 concrete multiple-choice questions for blocking forks, each presenting viable options, a recommended default, and explicit consequences.
3. For competing technical designs, evaluate at least two viable alternatives (including the simplest baseline) against shared criteria: complexity, velocity, operability, cost, and lock-in.
4. Record explicit non-goals alongside accepted defaults to prevent unapproved scope expansion.
5. Stop questioning once the next planning or implementation phase is safe and testable, and hand off confirmed decisions to `project-planner` or `system-design`.

## Rollback

Pause planning and re-enter discovery whenever newly surfaced constraints contradict an accepted assumption, invalidate a chosen option, or shift the primary product objective. Preserve prior assumptions for traceability.

## Exit Gate

Pass when blocking ambiguities are resolved or explicitly defaulted with user awareness, viable alternatives and accepted trade-offs are recorded, non-goals are stated, and downstream planning can proceed without guessing high-risk requirements.
