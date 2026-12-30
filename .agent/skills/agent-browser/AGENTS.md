# Agent Browser Agent Rules

> Generated from 1 source rules for agent-browser v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Browser Automation Release Gate](rules/engineering-spec.md) | Enforce fresh @ref snapshot invalidation after DOM mutations or navigation, allowlisted origins, prompt-injection containment, explicit mutation approval, and fail-closed verification. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
