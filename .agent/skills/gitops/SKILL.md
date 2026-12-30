---
name: gitops
description: This skill should be used when the user asks to "set up GitOps", "configure Argo CD", "configure Flux", "design Kubernetes promotion", or "control reconciliation drift". Do not use it for non-Kubernetes CI or simple hosted deployment.
metadata:
  id: gitops
  schema_version: "2.0.0"
  type: knowledge
  category: delivery
  risk_tier: critical
  version: "4.0.0"
  author: pikakit
  triggers: ["set up GitOps", "configure Argo CD", "configure Flux", "design Kubernetes promotion", "control reconciliation drift"]
  negative_triggers: ["design non-Kubernetes CI", "deploy a static site", "make a Git commit"]
  coordinates_with: [cicd-pipeline, server-ops]
  capabilities: [reconciliation-design, environment-promotion, drift-control, gitops-security]
  platforms: [kubernetes, argocd, flux]
  last_reviewed: "2026-12-30"
  review_interval_days: 90
---

# GitOps Delivery

Operate Kubernetes through declarative, versioned, continuously reconciled desired state.

## Workflow

1. Define repository ownership, environment boundaries, approvers, and cluster trust.
2. Separate application source, built artifacts, and environment configuration.
3. Keep secrets out of Git; deliver credentials via External Secrets Operator (ESO), SOPS, or Sealed Secrets.
4. Pin immutable artifact digests (`@sha256:...`) and validate manifests before promotion.
5. Configure reconciliation, sync-wave ordering, pruning, health checks, sync windows, and drift alerts by environment.
6. Promote through reviewed commits; eliminate out-of-band `kubectl` cluster mutation.
7. Test rollback as a desired-state Git revert and verify both controller and workload health.

## LLM Red Flags

- Passing repository tokens or passwords on CLI `argv` (`argocd repo add --password <token>`) instead of declarative External Secrets/SOPS or `--password-stdin`.
- Referencing raw env-style `$GITHUB_CLIENT_SECRET` in `argocd-cm` `dex.config` instead of `$dex.github.clientSecret` backed by `argocd-secret`.
- Emitting EOL `ingress-nginx` `Ingress` manifests instead of Kubernetes Gateway API (`Gateway` + `HTTPRoute`/`TLSRoute`).
- Enabling `automated.prune: true` across broad cluster scopes without preview, `PruneLast=true`, or cascade-deletion guardrails.
- Skipping `argocd.argoproj.io/sync-wave` ordering for CRDs/migrations vs workloads, or ignoring silent reconciliation drift.
- Committing plaintext Kubernetes `Secret` manifests or mutable `:latest` image tags into GitOps repos.

## Routing

- Read [argocd-setup.md](rules/argocd-setup.md) for Argo CD bootstrap, Gateway API routing, SSO secret refs, and RBAC.
- Read [sync-policies.md](rules/sync-policies.md) for reconciliation, pruning, sync waves, and promotion policy.
- Read [engineering-spec.md](rules/engineering-spec.md) for tool choice and production gates.

## Safety Gate

Block automatic pruning or broad cluster permissions until scope, preview, recovery, and monitoring are verified. Treat an unavailable controller, repository, signature check, or health signal as an incomplete deployment.
