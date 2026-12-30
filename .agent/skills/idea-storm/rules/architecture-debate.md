---
title: Architecture Debate Process
summary: Compare at least two viable architectural options against YAGNI, KISS, and shared operational criteria using a structured trade-off matrix, explicit non-goals, and recorded concessions.
kind: process
impact: standard
tags: [architecture, debate, trade-offs, yagni, kiss]
applies_to: [idea-storm]
last_reviewed: "2026-12-30"
sources:
  - title: Google Cloud Architecture Decision Records
    url: https://cloud.google.com/architecture/architecture-decision-records
  - title: AWS Well-Architected Framework
    url: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
---

# Architecture Debate Process

## Preconditions

- Capture a concise 1–2 sentence problem statement grounded in observed system state.
- Record known constraints: scale, latency/availability targets, team size and expertise, timeline, budget, and compliance obligations.
- Identify at least two genuinely viable architectural candidates—including the simplest baseline—before comparing options.

## Procedure

1. **Scout & Ground:** Separate observed repository facts from unverified assumptions before debating solutions.
2. **Apply Simplicity Pressure:** Test each candidate against YAGNI (needed now vs. speculative), KISS (lowest operational complexity), and reversibility (cost to migrate later).
3. **Stress-Test Failure Modes:** Probe failure behavior, data consistency, security boundaries, operational toil, and vendor lock-in across identical criteria.
4. **Build Trade-Off Matrix:** Document strengths, weaknesses, and accepted concessions cleanly without inventing fake numeric scores.
5. **Record Consensus & Non-Goals:** State the selected option, explicit non-goals, revisit trigger, and handoff inputs for `project-planner` or `system-design`.

### Analysis Template

```markdown
## Problem Statement
[1-2 sentence problem description]

## Constraints & Non-Goals
- Constraints: [scale, team, compliance, budget]
- Non-Goals: [explicitly excluded scope]

## Options Evaluated

### Option A: [Simplest Baseline]
| Strengths | Risks / Costs |
|-----------|---------------|
| + Low operational complexity | - Scaling ceiling at [threshold] |

**YAGNI:** Pass/Fail | **KISS:** Pass/Fail | **Reversibility:** High/Medium/Low

## Recommendation
- **Selected:** Option A
- **Accepted Trade-offs:** [explicit concessions]
- **Revisit Trigger:** [measurable threshold to reconsider]
```

## Rollback

Return to requirements discovery and reframe the problem statement if debate exposes contradictory constraints, missing stakeholder requirements, or no viable option within risk limits.

## Exit Gate

Pass when at least two realistic candidates were evaluated against identical criteria, accepted trade-offs and revisit triggers are recorded, non-goals are explicit, and the decision is ready for planning handoff.
