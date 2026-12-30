# Code Constitution Agent Rules

> Generated from 4 source rules for code-constitution v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | decision | [Governance Authority and Execution Precedence](rules/authority-and-precedence.md) | Resolve rule conflicts via strict precedence (safety > invariants > workflow/ADR > skill > style) and separate pre-approval stops from bounded post-approval execution. |
| critical | reference | [Authoritative State, Contract Boundaries, and Audit History](rules/data-invariants-and-history.md) | Enforce server/storage authority over persistent state, validate all trust-boundary contracts, isolate optimistic UI from persisted truth, and keep audit ledgers append-only. |
| high | process | [Constitution Governance Review and Release Gate](rules/engineering-spec.md) | Run a fail-closed v5 governance review verifying blast radius, contract compatibility, data authority, ADR waivers, rollback readiness, and reproducible evidence. |
| high | process | [Governance Violation Response and Exception Protocol](rules/violation-and-exception-protocol.md) | Handle governance violations fail-closed by risk tier, require evidence-backed expiring ADRs for deliberate waivers, and execute ownership-scoped honest rollback. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
