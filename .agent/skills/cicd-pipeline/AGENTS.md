# Cicd Pipeline Agent Rules

> Generated from 2 source rules for cicd-pipeline v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Production Release Process](rules/engineering-spec.md) | Build once from locked sources with SHA-pinned CI actions and OIDC credentials, attest SLSA provenance, promote immutable artifacts through gated rollouts, and enforce tested rollback thresholds. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [PaaS Deployment and Rollback Gates (Fly.io, Railway, Netlify, SST Ion)](rules/paas-deploy-gates.md) | Apply platform-specific deployment, volume/state locking, environment isolation, and rollback gates across Fly.io Machines, Railway, Netlify Edge/Functions, and SST Ion. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
