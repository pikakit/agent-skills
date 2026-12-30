---
name: vercel-deploy
description: This skill should be used when the user asks to "deploy to Vercel", "create a Vercel preview", "promote a Vercel deployment", or "debug a Vercel build". Do not use it for other platforms or general CI/CD architecture.
metadata:
  id: vercel-deploy
  schema_version: "2.0.0"
  type: knowledge
  category: delivery
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["deploy to Vercel", "create a Vercel preview", "promote a Vercel deployment", "debug a Vercel build"]
  negative_triggers: ["deploy to Cloudflare Workers or Pages", "design a general CI pipeline", "configure GitOps"]
  coordinates_with: [cicd-pipeline, nextjs-pro, test-architect]
  capabilities: [vercel-readiness, preview-workflow, production-promotion, rollback-planning]
  platforms: [vercel]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Vercel Deployment

Prepare and verify Vercel deployments without claiming an executable integration that is not present.

## Workflow

1. Confirm project root, framework, build command, output, runtime (Fluid Compute Node.js vs Edge), regions, and environment variables.
2. Run the same locked install, build, test, and security gates used in CI.
3. Verify secrets are scoped cleanly across Development, Preview, and Production and absent from source and `NEXT_PUBLIC_*` client bundles.
4. Create a preview through the project's configured Vercel integration.
5. Exercise critical routes, functions, redirects, headers, ISR/tag revalidation, and observability on the preview.
6. Promote the exact verified deployment with explicit production authorization.
7. Monitor health and business signals; roll back through Vercel's supported deployment controls when gates fail.

## LLM Red Flags

- Conflating **Fluid Compute** (in-function concurrency on Node.js runtime with `waitUntil` support) with the constrained **Edge Runtime** (no native Node binaries/filesystem, strict bundle limits).
- Assuming Preview and Production share identical environment variables—or leaking server secrets via `NEXT_PUBLIC_*` prefixes.
- Treating local `next dev` ISR behavior as proof of production Vercel Data Cache and CDN edge `revalidatePath`/`revalidateTag` invalidation parity.
- Hitting build-output traps: `output: 'export'` disabling Route Handlers/Server Actions, missing `images.remotePatterns`, or serverless function bundles exceeding the 250 MB unzipped limit.
- Reporting deployment success as soon as a preview URL is printed without waiting for Ready state and live HTTP probes.

## CLI Verification (When Installed & Authenticated)

Confirm CLI presence and account scope before executing remote commands (`vercel --version` and `vercel whoami`); treat missing CLI or missing auth as **blocked** rather than falling back silently:

```bash
# Inspect current deployments and record prior known-good production deployment ID
vercel ls

# Deploy prebuilt immutable output (after local `vercel build` + CI checks)
vercel deploy --prebuilt

# Promote exact verified preview deployment after explicit user approval
vercel promote <deployment-url-or-id>

# Roll back immediately to recorded known-good production deployment on failed probes
vercel rollback <deployment-url-or-id>
```

## Failure Contract

Do not report success from a URL alone. Require a successful deployment state and readiness checks. Report missing credentials, integration, build output, or verification as blocked rather than silently substituting another deployment path.

Read [engineering-spec.md](rules/engineering-spec.md) for preconditions, rollback, and the exit gate.
