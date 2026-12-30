---
title: Production Release Process
summary: Build once from locked sources with SHA-pinned CI actions and OIDC credentials, attest SLSA provenance, promote immutable artifacts through gated rollouts, and enforce tested rollback thresholds.
kind: process
impact: high
tags: [ci, cd, release, rollback, slsa]
applies_to: [github-actions, gitlab-ci, containers, cloud]
last_reviewed: "2026-12-30"
sources:
  - title: SLSA Build Track Specification v1.1
    url: https://slsa.dev/spec/v1.1/
  - title: GitHub Actions Security Hardening Guide
    url: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions
  - title: GitHub Actions OpenID Connect Hardening
    url: https://docs.github.com/en/actions/concepts/security/openid-connect
---

# Production Release Process

## Preconditions

Identify the source revision, immutable artifact digest, target environment, approver, service objectives, compatibility constraints, migration plan, rollback owner, and release window. Confirm third-party CI actions are pinned to 40-char commit SHAs, deployment credentials use short-lived OIDC least privilege, and required checks can run. Block release on unknown artifact identity or missing recovery evidence.

## Procedure

1. Build once from a reviewed, locked source revision without checking out untrusted PR code in privileged (`pull_request_target`) contexts.
2. Emit SLSA provenance / artifact attestations and scan dependencies, containers, and secrets.
3. Run applicable type, unit, integration, security, policy, migration, and documentation gates.
4. Promote the exact immutable artifact digest through staging to production—never rebuild for production.
5. Roll out with explicit health, error, latency, saturation, and business abort thresholds.
6. Pause or abort automatically when a threshold fails or telemetry disappears.
7. Verify the release, record redacted evidence (commit SHA, artifact digest, deployment ID), and close or escalate the change.

## Rollback

Reverse traffic to a known-good immutable artifact digest when application compatibility permits. Keep schema changes expand-contract so the previous version remains usable. Revoke rotated credentials and disable faulty feature flags. If rollback risks data loss, stop traffic-changing actions and execute an approved forward-fix or restore plan.

## Exit Gate

Pass only when all required gates executed, the deployed artifact matches verified provenance, health and business signals remain within thresholds, and rollback readiness is intact. A skipped required gate, timeout, missing tool, or unreadable result is a release failure, not a warning.
