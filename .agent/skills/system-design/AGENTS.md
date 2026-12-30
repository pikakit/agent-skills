# System Design Agent Rules

> Generated from 6 source rules for system-design v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Architecture Context Discovery](rules/context-discovery.md) | Gather quantified scale, team ownership, timeline, domain complexity, and NFR targets from observed repo context and targeted stakeholder discovery before proposing any topology. |
| high | process | [Architecture Decision Gate](rules/engineering-spec.md) | Require quantified constraints, simplest-baseline comparisons, failure/backpressure/idempotency analysis, explicit reversibility and rollback plans, and reviewable ADRs before committing architecture  |
| high | decision | [Architecture Pattern Selection](rules/pattern-selection.md) | Adopt architectural patterns only to solve a named measured constraint that a simpler baseline cannot meet, verifying team ownership, operational cost, and new failure modes before introducing complex |
| high | decision | [Trade-off Analysis and ADR](rules/trade-off-analysis.md) | Document consequential architectural choices in sequentially numbered ADRs with viable alternatives, honest concessions, distributed failure mitigations, and measurable revisit triggers. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Architecture Examples](rules/examples.md) | Illustrative MVP, SaaS, and Enterprise topology progressions showing explicit trade-offs, operational budgets, and measurable migration triggers rather than one-size-fits-all templates. |
| standard | reference | [Architecture Patterns Reference](rules/patterns-reference.md) | Reference catalog mapping data access, domain logic, distributed system, communication, resilience, and observability patterns to their concrete forces, complexity, and non-goals. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
