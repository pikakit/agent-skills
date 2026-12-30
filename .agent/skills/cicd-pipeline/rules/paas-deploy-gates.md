---
title: PaaS Deployment and Rollback Gates (Fly.io, Railway, Netlify, SST Ion)
summary: Apply platform-specific deployment, volume/state locking, environment isolation, and rollback gates across Fly.io Machines, Railway, Netlify Edge/Functions, and SST Ion.
kind: reference
impact: standard
tags: [paas, flyio, railway, netlify, sst]
applies_to: [cloud, containers, serverless]
last_reviewed: "2026-12-30"
sources:
  - title: Fly.io Machines Documentation
    url: https://docs.fly.io/machines
  - title: Railway Deployments Reference
    url: https://docs.railway.com/deployments/reference
  - title: Netlify Edge Functions Overview
    url: https://docs.netlify.com/build/edge-functions/overview/
  - title: SST Ion Documentation
    url: https://sst.dev/docs/
---

# PaaS Deployment and Rollback Gates (Fly.io, Railway, Netlify, SST Ion)

## Guidance

### 1. Fly.io (Machines, Volumes, Release Commands)

- **Deployment strategy**: Use `fly deploy --strategy rolling` or `--strategy bluegreen` for stateless multi-machine services; confirm HTTP/TCP health checks pass before traffic shifts.
- **Volume locality trap**: Fly Volumes are pinned to a single physical host and region—single-machine apps with attached volumes cannot do zero-downtime blue-green swaps without downtime or replicated storage (e.g., LiteFS/managed Postgres).
- **Migrations**: Run expand-contract migrations in `release_command` (which executes in an ephemeral Machine before app Machines roll); keep `release_command` idempotent and bounded below timeout limits.
- **Rollback**: Record the prior release image digest via `fly releases --image` and revert via `fly deploy --image <known-good-image>`; remember volume data does not automatically roll back with the image.

### 2. Railway (Immutable Snapshots & Health Checks)

- **Health check gating**: Configure `healthcheckPath` and `healthcheckTimeout` (`railway.json` / `railway.toml`) so Railway holds traffic on the previous active deployment until the new container responds `200 OK`.
- **Environment isolation**: Separate `staging` and `production` Railway environments with distinct database services and scoped service variables; never point staging deploys at production database URLs.
- **Rollback**: Use Railway's one-click/CLI deployment rollback to re-activate a prior immutable deployment snapshot; ensure migrations remain backward-compatible because persistent database volumes retain post-deploy writes.

### 3. Netlify (Edge Functions, Functions, Atomic Deploys)

- **Runtime split**: Keep **Edge Functions** (Deno isolate runtime at the CDN edge) lightweight for rewrites, auth header checks, and geo routing—move Node-specific SDKs, heavy dependencies, and longer executions to standard **Netlify Functions**.
- **Config parity**: Verify `netlify.toml` build command, publish directory, `_redirects`, and `_headers` on immutable Deploy Previews before publishing to production.
- **Rollback**: Netlify publishes are atomic—restore a known-good deploy immediately via Netlify's instant rollback to the prior deploy ID (verify environment variable snapshots match the rolled-back build).

### 4. SST Ion (Stage Isolation & State Locking)

- **Stage isolation**: Enforce strict `--stage` separation (personal developer stages for `sst dev`, dedicated `--stage staging` and `--stage production` in CI via OIDC—never run local `sst deploy --stage production` casually).
- **State locking**: SST Ion uses Pulumi state storage (S3/Cloudflare R2 backend); serialize CI deploys per stage with concurrency groups (`concurrency: { group: sst-<stage>, cancel-in-progress: false }`) so concurrent runs do not collide on state locks or leave orphaned locks (`sst unlock` only after verifying zero active runs).
- **Secrets & diff gate**: Provision secrets exclusively via `sst secret set <Name> --stage <stage>` (never plaintext in `sst.config.ts`) and inspect `sst diff --stage production` before applying infrastructure mutations.
