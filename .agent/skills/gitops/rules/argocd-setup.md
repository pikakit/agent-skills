---
title: Argo CD Setup and Access Control
kind: reference
impact: critical
tags: [gitops, argocd, rbac, gateway-api, sso]
applies_to: [kubernetes, argocd]
last_reviewed: "2026-12-30"
sources:
  - title: Argo CD Getting Started
    url: https://argo-cd.readthedocs.io/en/stable/getting_started/
  - title: Argo CD RBAC Configuration
    url: https://argo-cd.readthedocs.io/en/stable/operator-manual/rbac/
  - title: Argo CD User Management and SSO
    url: https://argo-cd.readthedocs.io/en/stable/operator-manual/user-management/
  - title: Kubernetes Gateway API
    url: https://kubernetes.io/docs/concepts/services-networking/gateway/
  - title: Kubernetes Gateway API Specification
    url: https://gateway-api.sigs.k8s.io/
---

# Argo CD Setup and Configuration

> Production installation, Kubernetes Gateway API exposure, secret-safe repository auth, Dex SSO, and least-privilege RBAC.

## Scope

Apply to Argo CD installation, Gateway API routing, repository and cluster credentials, SSO, RBAC, projects, and controller blast radius.

## Guidance

### Installation Methods

```bash
# 1. High Availability installation (recommended for production)
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/ha/install.yaml

# 2. Helm installation (pin chart version in production)
helm repo add argo https://argoproj.github.io/argo-helm
helm install argocd argo/argo-cd -n argocd --create-namespace --version <pinned-chart-version>
```

### Bootstrap Access (Disable Local Admin After SSO)

```bash
kubectl port-forward svc/argocd-server -n argocd 8080:443
argocd admin initial-password -n argocd
# After verifying SSO + RBAC, disable built-in admin in argocd-cm (`admin.enabled: "false"`)
# and delete `argocd-initial-admin-secret`.
```

### Expose Argo CD with Kubernetes Gateway API (`HTTPRoute`)

`ingress-nginx` is EOL — use **Kubernetes Gateway API** (`gateway.networking.k8s.io/v1`) with TLS terminated at the cluster `Gateway` (set `server.insecure: "true"` in `argocd-cmd-params-cm` so internal Gateway-to-server routing avoids double-TLS loops, or use `TLSRoute` for end-to-end TLS passthrough):

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: argocd-server-route
  namespace: argocd
spec:
  parentRefs:
    - name: platform-gateway
      namespace: gateway-system
      sectionName: https
  hostnames:
    - argocd.example.com
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: argocd-server
          port: 80
```

### Secret-Safe Repository Registration

Never pass `--password <token>` directly on the CLI (exposes credentials in shell history and process `argv`). Prefer declarative Kubernetes `Secret` objects provisioned by **External Secrets Operator (ESO)** or **SOPS**, or pass secrets via `--password-stdin`:

```yaml
# Preferred: Declarative repository Secret (managed by ESO / SOPS, never plaintext in Git)
apiVersion: v1
kind: Secret
metadata:
  name: repo-platform-apps
  namespace: argocd
  labels:
    argocd.argoproj.io/secret-type: repository
stringData:
  type: git
  url: https://github.com/org/repo.git
  username: git-bot
  password: <injected-by-external-secrets-operator>
```

```bash
# Interactive fallback: read token from stdin rather than command-line argv
printf '%s' "$GIT_TOKEN" | argocd repo add https://github.com/org/repo.git \
  --username git-bot \
  --password-stdin
```

### SSO Configuration (GitHub OAuth via `argocd-secret`)

Argo CD ConfigMap `$` placeholders resolve **only** against keys in `argocd-secret` (or secrets labeled `app.kubernetes.io/part-of: argocd`) — never shell environment variable names like `$GITHUB_CLIENT_SECRET`:

```yaml
# 1. Secret key managed via External Secrets Operator / SOPS inside argocd-secret:
#    data: { dex.github.clientSecret: <base64-secret> }

# 2. ConfigMap referencing $dex.github.clientSecret
apiVersion: v1
kind: ConfigMap
metadata:
  name: argocd-cm
  namespace: argocd
data:
  url: https://argocd.example.com
  admin.enabled: "false"
  dex.config: |
    connectors:
      - type: github
        id: github
        name: GitHub
        config:
          clientID: "<github-oauth-client-id>"
          clientSecret: $dex.github.clientSecret
          orgs:
            - name: my-org
```

### Least-Privilege RBAC (`argocd-rbac-cm`)

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: argocd-rbac-cm
  namespace: argocd
data:
  policy.default: role:readonly
  policy.csv: |
    p, role:developers, applications, get, */dev, allow
    p, role:developers, applications, sync, */dev, allow
    p, role:operators, applications, *, */*, allow
    g, my-org:devs, role:developers
    g, my-org:ops, role:operators
```

### Hardening Checklist

1. Restrict workloads with dedicated `AppProject` allowlists (`sourceRepos`, `destinations`, `clusterResourceWhitelist`).
2. Enforce SSO, disable built-in `admin`, and delete `argocd-initial-admin-secret`.
3. Deliver all credentials via External Secrets Operator / SOPS — zero secrets in Git or CLI `argv`.
4. Route traffic through Kubernetes Gateway API with cert-manager TLS.
5. Enable audit logging, Prometheus reconciliation metrics, and sync windows for production.

## Verification

Verify Gateway API TLS routing, SSO group-to-RBAC mapping (`argocd admin settings rbac can`), `argocd-secret` key substitution, project scope boundaries, repository credential rotation, disabled local `admin`, and controller failover before production rollout.
