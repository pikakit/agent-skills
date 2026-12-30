# Execution Reporter Agent Rules

> Generated from 1 source rules for execution-reporter v5.1.0. Do not edit directly.

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | process | [Execution Progress and Reporting Gate](rules/engineering-spec.md) | Record `resolver_mode`, resolved `effort`, actually read `full` skills, executed `on_failure` lazy verifiers, and every skipped route with its exact reason (`condition_not_met` or `effort_below_minimu |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
