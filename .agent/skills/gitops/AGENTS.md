# Gitops Agent Rules

> Generated from 3 source rules for gitops v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | reference | [Argo CD Setup and Access Control](rules/argocd-setup.md) | `ingress-nginx` is EOL — use Kubernetes Gateway API (`gateway.networking.k8s.io/v1`) with TLS terminated at the cluster `Gateway` (set `server.insecure: "true"` in `argocd-cmd-params-cm` so internal G |
| critical | decision | [GitOps Reconciliation Decision](rules/engineering-spec.md) | Use a pull-based controller when Kubernetes desired state can be declarative, versioned, automatically reconciled, and continuously observed. Keep environment changes in reviewed Git history, referenc |
| critical | reference | [GitOps Reconciliation Policies](rules/sync-policies.md) | Apply to automated/manual reconciliation, pruning, self-healing, windows, retries, health, drift, promotion, and rollback. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
