# Vercel Deploy Agent Rules

> Generated from 1 source rules for vercel-deploy v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Verified Vercel Release Process](rules/engineering-spec.md) | Verify Vercel build output, runtime parity (Fluid Compute vs Edge), scoped environment variables, preview readiness probes, exact production promotion, and instant rollback before completion. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
