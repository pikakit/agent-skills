---
title: Portable Skill Routing and JIT Loading Gate
kind: process
impact: high
tags: [routing, workflow-resolution, jit-loading, fail-closed]
applies_to: [smart-router]
last_reviewed: "2026-12-30"
sources:
  - title: PikaKit Workflow Schema v2
    internal_ref: ../../../standards/workflow.schema.json
  - title: PikaKit Skill Descriptor Schema v2
    internal_ref: ../../../standards/skill.schema.json
---

# Portable Skill Routing and JIT Loading Gate

## Preconditions

- Inspect available schema-validated workflow descriptors, installed `SKILL.md` descriptors, and observed repository manifests (`package.json`, `tsconfig.json`, `pyproject.toml`, `wrangler.toml`, `prisma/`, lockfiles, or platform configs).
- Collect only directly observed stack signals and explicit user intent; never fabricate context flags to force a conditional skill route.
- Confirm whether Tier 1 (`npm run workflow:resolve`), Tier 2 (external kit CLI with `--project .`), or Tier 3 (`declarative_fallback`) is available in the current repository.

## Procedure

1. Verify that the selected workflow or direct skill matches positive triggers and that no negative trigger describes the request better.
2. Execute 3-Tier Portable Skill Resolution in order:
   - **Tier 1:** `npm run workflow:resolve -- <workflow> --auto-context` (adding repeatable `--context key=value` only for non-detectable user intent).
   - **Tier 2:** External kit resolver with `--project . --auto-context` and repeatable `--context key=value` flags.
   - **Tier 3:** Declarative YAML resolution from the workflow frontmatter, observed repository manifests, and installed `SKILL.md` descriptors, recording `resolver_mode: declarative_fallback`.
3. Evaluate every conditional route's `when:` predicates strictly against observed context; record unmatched conditional routes as `skipped/condition_not_met`.
4. Enforce fail-closed validation across all tiers: verify every required skill descriptor, declared capability, and declared executable entrypoint (`entrypoint` / `entrypoints`) exists and is valid before allowing execution to proceed.
5. Schedule Just-In-Time (JIT) phase loading: read each selected skill's `SKILL.md` completely immediately before its first active phase, loading referenced `rules/` progressively only when that concern arises. Never act on an unread skill or invoke a knowledge-only skill as an executable command.
6. Hand off `resolver_mode`, active skills per phase, declared entrypoints, and `skipped/condition_not_met` routes to `lifecycle-orchestrator` and `execution-reporter`.

## Rollback

Fail closed immediately with exit `2` (configuration error) when any required skill descriptor, capability, or declared entrypoint is missing or invalid in any resolution tier. If user scope changes mid-run, discard stale assumptions and re-resolve from observed context instead of silently substituting undeclared skills or reporting a skipped route as executed.

## Exit Gate

Pass when `resolver_mode` is recorded, every required route, capability, and entrypoint resolves with zero configuration errors or circular dependencies, every unmatched conditional route is labeled `skipped/condition_not_met`, and every active skill is loaded JIT before its first active phase.
