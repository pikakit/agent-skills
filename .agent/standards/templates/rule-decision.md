---
title: Concrete Architectural Decision Title
summary: One-sentence statement of the default architectural choice, selection criteria, and primary trade-off governed by this rule.
kind: decision
impact: high
tags: [architecture, decision, trade-offs]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: W3C Process Document
    url: https://www.w3.org/policies/process/
---

# Concrete Architectural Decision Title

## Decision

State the recommended default choice clearly and concisely, including the bounded alternatives and explicit boundaries where the decision applies.

## Use When

- List concrete, observable repository or workload conditions that justify choosing this option.
- Specify measurable thresholds (scale, latency, team ownership, or compatibility constraints).

## Avoid When

- List concrete scenarios where this option adds unnecessary complexity or fails key requirements.
- Name the simpler or better-fitting alternative for each case.

## Trade-offs

- **Gains**: State exact reliability, performance, or maintainability improvements.
- **Costs**: State operational overhead, latency, lock-in, or migration costs explicitly.

## Verification

State how to verify the chosen option matches observed repository constraints and remains reversible if assumptions change.
