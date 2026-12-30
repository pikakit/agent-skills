---
name: cloudflare-deploy
description: Deploy Cloudflare Workers, Pages, and D1 via Wrangler with binding parity, migration gates, and rollback. Not for Vercel or Kubernetes GitOps.
metadata:
  id: cloudflare-deploy
  schema_version: "2.0.0"
  type: hybrid
  category: delivery
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [deploy to Cloudflare Workers, deploy to Cloudflare Pages, run wrangler deploy or rollback, apply D1 migrations]
  negative_triggers: [deploy to Vercel, configure Kubernetes GitOps, generic CI pipeline]
  coordinates_with: [cicd-pipeline, security-scanner, data-modeler]
  capabilities: [cloudflare-readiness, workers-pages-deploy, d1-migration-ordering, rollback-planning]
  entrypoints:
    wrangler-audit: {script: .agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [cloudflare, workers, pages]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Cloudflare Deployment

Ship Cloudflare Workers, Pages, and D1 changes through verified Wrangler CLI commands, strict environment binding parity, forward-compatible migration ordering, and a pre-recorded rollback target.

## Topology: Workers vs. Pages

- **Workers (`wrangler.toml` / `wrangler.jsonc` with `main` or static `assets`):** Prefer immutable staged uploads (`wrangler versions upload [--env <env>]` followed by `wrangler versions deploy`) or `wrangler deploy [--env <env>]`. Record the prior live version via `wrangler deployments list` / `wrangler versions list` before mutating, and roll back via `wrangler rollback <version-id> [--env <env>]`.
- **Pages (`pages_build_output_dir` or `functions/`):** Build the output bundle first, confirm `_routes.json`, `_headers`, and `_redirects`, record the current production deployment via `wrangler pages deployment list --project-name <name>`, and publish via `wrangler pages deploy <dist> --project-name <name> [--branch <branch>]`.

## Configuration, Bindings & Secrets Parity

1. Verify `wrangler --version` and `wrangler whoami` before any remote call; treat missing CLI, missing auth, or ambiguous account/environment selection as **blocked** rather than guessing.
2. Separate environments explicitly (`--env staging` vs. default/production). **Wrangler gotcha:** environment blocks (`[env.<name>]`) do **not** inherit top-level `d1_databases`, `r2_buckets`, `kv_namespaces`, `queues`, `durable_objects`, `services`, or `vars` — verify every binding exists in the target environment.
3. Provision secrets strictly via `wrangler secret put <NAME> [--env <env>]` (or `wrangler pages secret put`). Never store secrets in `wrangler.toml` `vars`, commit `.dev.vars`, or expose server secrets through client-bundled `VITE_*` / `NEXT_PUBLIC_*` prefixes.

## D1 Migration Ordering Gate (Hard Stop)

1. Inspect `migrations/` or `worker/migrations/` (`migrations_dir`) and check remote state with `wrangler d1 migrations list <db> --remote [--env <env>]`.
2. **Stop for explicit user approval** and capture recovery baseline (`wrangler d1 export <db> --remote --output <backup.sql>` or Time Travel bookmark via `wrangler d1 time-travel info <db>`) before applying remote DDL.
3. Follow **expand-contract** ordering: apply backward-compatible additive migrations (`wrangler d1 migrations apply <db> --remote [--env <env>]`) **before** deploying Worker code that reads new columns/tables, and defer destructive `DROP`/`RENAME` migrations until after the new Worker passes post-deploy soak and exits the rollback window.

## Release & Rollback Verification

1. Run local build, typecheck, tests, and secret scan before publishing.
2. Record the new immutable version/deployment ID returned by Wrangler.
3. Probe declared HTTP health endpoints (status, payload contract, cache/security headers) and observe live error telemetry (`wrangler tail [--env <env>]`) before reporting success.
4. On failed health checks or elevated 5xx rates, revert Worker traffic immediately via `wrangler rollback <prior-version-id>` (or re-deploy the verified Pages deployment); never run destructive D1 rollbacks automatically — require explicit approval for Time Travel restore.

## CLI

```bash
# Offline static audit of wrangler.toml / wrangler.jsonc, .dev.vars, env bindings, and D1 migrations
node --import tsx .agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts [targetDir] [--root <dir>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [wrangler]` in text mode), `1` errors found, `2` invalid flags or runtime error.

Read [engineering-spec.md](rules/engineering-spec.md) for preconditions, rollback constraints, and the exit gate.
