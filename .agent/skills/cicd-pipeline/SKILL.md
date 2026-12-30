---
name: cicd-pipeline
description: Design CI pipelines, production rollouts, deployment gates, canary or blue-green releases, and rollback plans. Do not use for routine Git operations or simple Vercel-only releases without CI/CD gates.
metadata:
  id: cicd-pipeline
  schema_version: "2.0.0"
  type: knowledge
  category: delivery
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["design a CI pipeline", "plan a production rollout", "add deployment gates", "choose canary or blue-green", "define rollback"]
  negative_triggers: ["make a Git commit", "deploy a simple Vercel-only project without CI/CD release gates", "configure Kubernetes reconciliation"]
  coordinates_with: [security-scanner, git-workflow, gitops, cloudflare-deploy]
  capabilities: [pipeline-design, release-gating, rollout-strategy, rollback-planning]
  platforms: [github-actions, gitlab-ci, containers, cloud]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# CI/CD Pipeline

Design deterministic delivery with immutable inputs, OIDC least privilege, SLSA provenance, observable rollout, and an exercised recovery path.

## Workflow

1. Identify protected environments, approvers, compliance controls, and service objectives.
2. Build once; attest SLSA provenance, store, and promote the same immutable artifact.
3. Pin third-party Actions to full 40-char commit SHAs, isolate untrusted PRs, and use short-lived OIDC federation instead of static cloud keys.
4. Gate release on applicable tests, security checks, migrations, and artifact provenance.
5. Choose rolling, blue-green, or canary rollout from state compatibility and risk.
6. Define automatic abort signals and a human stop mechanism before deployment.
7. Verify service health and business outcomes, then record evidence and close the change.

## LLM Red Flags

- Pinning third-party GitHub Actions to mutable tags (`@v4`, `@main`) instead of full 40-character commit SHAs (`@<sha> # v4.x.y`).
- Checking out untrusted PR head code (`github.event.pull_request.head.sha`) inside a `pull_request_target` workflow (arbitrary RCE with write tokens and repository secrets).
- Storing static long-lived AWS/GCP/Cloudflare access keys in CI secrets instead of short-lived OIDC (`permissions: { id-token: write }`).
- Rebuilding artifacts per environment or promoting container images by mutable tags (`:latest`) without SLSA provenance/digest verification.
- Using default `permissions: write-all` instead of top-level `permissions: read-all` / `{}` with per-job least privilege.

## Failure Contract

Stop on failed, skipped-required, timed-out, or unavailable gates. Never treat tool failure as a clean result. Preserve redacted logs, artifact digest, deployment identity, and rollback outcome.

## Rollback

Prefer traffic reversal to a known-good immutable artifact. Use expand-contract database changes so application rollback remains possible. Rehearse rollback and define the point after which forward-fix is safer.

## Routing

| Concern | Read |
|---|---|
| Cross-cutting production release & rollback gate | [engineering-spec.md](rules/engineering-spec.md) |
| PaaS deploy & rollback gates (Fly.io, Railway, Netlify, SST Ion) | [paas-deploy-gates.md](rules/paas-deploy-gates.md) |
