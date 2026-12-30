# Debug Pro Agent Rules

> Generated from 1 source rules for debug-pro v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Production verification gates](rules/production-gates.md) | Trace the causal producer and apply the smallest diff that resolves the root cause without weakening assertions or introducing silent fallbacks. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
