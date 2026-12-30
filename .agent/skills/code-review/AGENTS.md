# Code Review Agent Rules

> Generated from 1 source rules for code-review v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Risk-Prioritized Code Review Gate](rules/engineering-spec.md) | Enforce read-only diff inspection with caller/schema context, strict BLOCKING/SUGGESTION/NIT/QUESTION taxonomy, concrete failure-scenario proof, security/migration escalation, and anti-LGTM exit repor |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
