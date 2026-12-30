# Observability Agent Rules

> Generated from 1 source rules for observability v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Telemetry Rollout Gate](rules/engineering-spec.md) | Enforce OTel semantic conventions, low-cardinality metric labels, W3C traceparent async propagation, serverless forceFlush shutdown, pre-export PII redaction, and SLO burn-rate alerts with non-blockin |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
