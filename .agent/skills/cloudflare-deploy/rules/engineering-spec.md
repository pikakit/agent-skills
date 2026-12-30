---
title: Verified Cloudflare Workers, Pages, and D1 Release Process
kind: process
impact: high
tags: [cloudflare, workers, pages, d1, wrangler, rollback]
applies_to: [cloudflare, workers, pages]
last_reviewed: "2026-12-30"
sources:
  - title: Cloudflare Wrangler CLI Commands
    url: https://developers.cloudflare.com/workers/wrangler/commands/
  - title: Cloudflare D1 Migrations Reference
    url: https://developers.cloudflare.com/d1/reference/migrations/
---

# Verified Cloudflare Workers, Pages, and D1 Release Process

## Preconditions

Confirm the target Cloudflare account (`wrangler whoami`), project topology (Workers vs. Pages), `wrangler.toml`/`wrangler.jsonc` path, target environment (`--env`), compatibility date/flags, non-inherited environment bindings (`d1_databases`, `r2_buckets`, `kv_namespaces`, `queues`, `vars`), provisioned secret names, pending D1 migrations, declared HTTP health endpoints, and the current live version or deployment ID for rollback. Require passing repository build, typecheck, test, and secret-scan gates before any remote command.

## Procedure

1. Verify Wrangler authentication and inspect the current live release (`wrangler deployments list` / `wrangler versions list` for Workers, or `wrangler pages deployment list --project-name <name>` for Pages) to record the rollback target.
2. Audit `wrangler.toml`/`wrangler.jsonc` to verify all target-environment bindings are explicitly declared and no secret values appear in `vars`, `.dev.vars`, or client bundle outputs.
3. If `migrations/` or `worker/migrations/` contains pending D1 migrations, inspect `wrangler d1 migrations list <db> --remote [--env <env>]`, require explicit approval plus an export or Time Travel bookmark, verify expand-contract backward compatibility, and run `wrangler d1 migrations apply <db> --remote [--env <env>]` before Worker traffic shifts.
4. Publish the verified build:
   - Workers: upload an immutable version (`wrangler versions upload [--env <env>]`) and deploy (`wrangler versions deploy`), or run `wrangler deploy [--env <env>]`.
   - Pages: run `wrangler pages deploy <dist> --project-name <name> [--branch <branch>]`.
5. Record the newly emitted version/deployment ID and probe declared HTTP health endpoints and critical routes on the live target domain; verify zero unexpected 5xx spikes or uncaught exceptions via `wrangler tail` or Cloudflare telemetry.

## Rollback

For Workers, execute `wrangler rollback <prior-version-id> [--env <env>]` to shift traffic back to the recorded known-good version. For Pages, re-deploy or roll back through Cloudflare Pages deployment controls to the recorded prior deployment. Keep all D1 schema changes forward-compatible with the rollback version so code reversal never breaks active queries; invoke D1 Time Travel restore only with explicit user approval and documented data-loss assessment. After rollback, re-probe health endpoints and preserve redacted logs and deployment IDs.

## Exit Gate

Pass only when Wrangler reports a successful version/deployment state, the immutable deployment ID and prior rollback target ID are recorded, environment bindings and secret presence are verified, any applied D1 migrations succeeded with forward compatibility, and live HTTP readiness probes pass with observed responses. Treat missing Wrangler CLI, missing authentication, unverified bindings, or skipped health probes as blocked rather than passed.
