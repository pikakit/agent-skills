---
name: smart-router
description: This skill should be used when the user asks to classify a request, choose a specialist skill, resolve overlapping skill triggers, or design multi-domain routing.
metadata:
  id: smart-router
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: standard
  version: "3.9.224"
  author: pikakit
  triggers: ["classify a request", "choose a specialist skill", "resolve overlapping skill triggers", "design multi-domain routing"]
  negative_triggers: ["execute the selected task", "author a new specialist skill", "report task progress"]
  coordinates_with: [lifecycle-orchestrator, execution-reporter, skill-generator]
  capabilities: ["intent classification", "skill selection", "overlap resolution", "routing explanation"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Smart Router

Select the smallest valid set of schema-backed skills using the v5 3-Tier Portable Skill Resolution contract, observed `when:` predicates, fail-closed validation, and Just-In-Time (JIT) phase loading.

## 3-Tier Portable Skill Resolution

Resolve required and conditional routes using the first available tier:

1. **Tier 1 (Local Kit Script):** Run `npm run workflow:resolve -- <workflow> --auto-context` when `package.json` defines `workflow:resolve`, adding repeatable `--context key=value` flags only for non-detectable user intent (repeated keys accumulate multi-valued context).
2. **Tier 2 (External Kit CLI):** When operating on a consumer repository from an external PikaKit installation, invoke the kit resolver with `--project . --auto-context` plus repeatable `--context key=value` flags.
3. **Tier 3 (`declarative_fallback`):** When neither a local `workflow:resolve` script nor an external kit CLI is available, resolve directly from the workflow descriptor's YAML frontmatter, observed repository manifests (`package.json`, `tsconfig.json`, `pyproject.toml`, `wrangler.toml`, `prisma/`, lockfiles, or platform configs), and installed `SKILL.md` descriptors. Record `resolver_mode: declarative_fallback`.

## Routing & JIT Loading Protocol

1. Match concrete positive triggers and reject candidates whose negative triggers fit better.
2. Evaluate conditional `when:` predicates strictly against observed repository and request facts; never fabricate context to force a route. Mark unmatched conditional routes `skipped/condition_not_met`.
3. **Fail Closed (Exit `2`):** Stop immediately with configuration error (`exit 2`) across all three tiers if any required skill descriptor, declared capability, or declared executable entrypoint (`entrypoint` or `entrypoints`) is missing or invalid.
4. **Just-In-Time (JIT) Phase Loading:** Read each selected skill's `SKILL.md` completely **before its first active phase** rather than preloading every conditional or downstream skill upfront before triage. Load `rules/` progressively only when applicable; never act on an unread skill.
5. Resolve overlaps by output/side-effect ownership, specificity, and risk; report `resolver_mode`, selected skills, and `skipped/condition_not_met` routes briefly without duplicating specialist execution.

## Failure Modes

Avoid keyword-only routing, circular coordination, self-routing, substituting undeclared skills, or loading every adjacent skill. Honor explicit user routing unless it conflicts with policy or cannot execute the requested work.

Read [rules/engineering-spec.md](rules/engineering-spec.md) for the v5 portable resolution contract, fail-closed checks, and routing exit gates.
