# Lifecycle Orchestrator Agent Rules

> Generated from 1 source rules for lifecycle-orchestrator v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Lifecycle Orchestration Release Gate](rules/engineering-spec.md) | Enforce the v5 seven-phase workflow contract, disjoint owned_paths, serialized shared manifests, hard pre-execute approval, bounded retries with circuit breaker, in-session checkpoints, and honest rol |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
