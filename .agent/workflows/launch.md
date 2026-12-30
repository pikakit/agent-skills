---
id: launch
schema_version: 2.0.0
version: 5.1.0
description: Release a verified immutable build artifact to staging or production on Vercel, Cloudflare, GitOps, or PaaS (Fly.io, Railway, Netlify, SST) with preflight, secret scan, health probes, and rollback ID.
tier: core
kind: pipeline
execution_mode: deployment
effort_profiles: [ deep ]
risk_tier: critical
triggers:
  - deploy this release to production
  - promote this build live
  - run the production release workflow
  - ship verified artifacts to Vercel, Cloudflare, GitOps, or PaaS
  - execute a production deployment with rollback readiness
negative_triggers:
  - start a local development preview server
  - design a CI/CD pipeline YAML only without deploying
  - review pull request diff without deploying
  - run local unit tests without releasing
platforms: [ windows, linux, macos ]
network_policy: allow_declared
timeout_minutes: 60
side_effects: [ read, write, process, network, deploy ]
skills:
  required:
    - id: cicd-pipeline
      phases: [ preflight, deploy, rollback ]
      capabilities: [ release-gating ]
    - id: git-workflow
      phases: [ preflight ]
      capabilities: [ branch-management ]
    - id: security-scanner
      phases: [ security ]
      capabilities: [ risk-triage ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: knowledge-compiler
      phases: [ security ]
      capabilities: [ secret prefilter ]
      entrypoint: secret-scan
      load_mode: on_failure
    - id: server-ops
      phases: [ readiness, rollback ]
      capabilities: [ service lifecycle planning ]
  conditional:
    - id: cloudflare-deploy
      phases: [ preflight, deploy, rollback ]
      capabilities: [ workers-pages-deploy, rollback-planning ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
    - id: vercel-deploy
      phases: [ deploy, rollback ]
      capabilities: [ production-promotion ]
      when: [ provider=vercel ]
    - id: gitops
      phases: [ deploy, rollback ]
      capabilities: [ environment-promotion ]
      when: [ provider=gitops ]
    - id: problem-checker
      phases: [ preflight ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, preflight, security, readiness, verification, completion ]
approval_gates:
  - before_phase: deploy
    requires: Explicit final user sign-off after showing preflight results, target environment, immutable artifact ID, DB/secret migration impact, and rollback deployment ID.
last_reviewed: 2026-12-30
review_interval_days: 90
---

# /launch - Production Release

Fail closed unless target environment, immutable artifact, security/secret scans, health endpoint contract, user sign-off, and rollback deployment ID are verified.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- launch --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `cicd-pipeline`, `git-workflow`, `security-scanner` [`security-audit`, lazy], `knowledge-compiler` [`secret-scan`, lazy], `server-ops`
- **Conditional:** `cloudflare-deploy` [`wrangler-audit`], `vercel-deploy`, `gitops`, `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm target environment, provider (Vercel/Cloudflare/GitOps/PaaS), immutable artifact, DB/secret dependencies, and rollback target.
2. **preflight**: Verify clean release input, build/test gates, `wrangler-audit` (for Cloudflare), and git release state. *(JIT load: `cicd-pipeline`, `git-workflow`)*
3. **security**: Run `secret-scan`, `security-audit`, and release dependency checks. *(JIT load: `security-scanner`, `knowledge-compiler`)*
4. **deploy**: Deploy through the installed provider CLI/adapter only after final user approval and record deployment ID. *(JIT load: `cicd-pipeline`)*
5. **readiness**: Probe declared health endpoints and observe initial error-rate/latency stability. *(JIT load: `server-ops`)*
6. **rollback**: Trigger provider rollback to the recorded prior deployment ID if readiness fails. *(JIT load: `cicd-pipeline`, `server-ops`)*
7. **complete**: Report deployment ID, observed health responses, rollback target, and residual risk.

## Approval Gates (Hard Stop)

- Before **deploy**: Explicit final user sign-off after showing preflight results, target environment, immutable artifact ID, DB/secret migration impact, and rollback deployment ID.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Deployment contract: Never run repository-wide reset, clean, or restore; require immutable artifact identity, pre-verified rollback deployment ID, and declared health probes.

## Completion Gate

- Explicit pre-deploy user approval, immutable artifact ID, and provider deployment ID are recorded.
- Secret scan (`secret-scan`), `security-audit`, and declared health endpoint probes passed with observed evidence.
- Rollback target ID was verified before promotion; zero unverified zero-downtime claims.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
