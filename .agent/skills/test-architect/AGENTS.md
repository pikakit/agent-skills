# Test Architect Agent Rules

> Generated from 1 source rules for test-architect v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Risk-Based Test Architecture Gate](rules/engineering-spec.md) | Map test layers to concrete failure risks, favor lightweight fakes over brittle mocks, isolate clocks/state/networks for deterministic runs, and reject zero-test-green or weakened-assertion passes. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
