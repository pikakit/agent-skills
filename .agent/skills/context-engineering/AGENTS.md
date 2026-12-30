# Context Engineering Agent Rules

> Generated from 1 source rules for context-engineering v3.9.224. Do not edit directly.

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | process | [Context Reduction Gate](rules/engineering-spec.md) | Load active skills Just-In-Time (JIT) before their first active phase and prune superseded intermediate tool output rather than preloading downstream skills upfront. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
