---
name: skill-generator
description: This skill should be used when the user asks to generate a reusable skill, convert validated patterns into a skill, scaffold skill resources, or review a generated skill package.
metadata:
  id: skill-generator
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: high
  version: "3.9.224"
  author: pikakit
  triggers: ["generate a reusable skill", "convert validated patterns into a skill", "scaffold skill resources", "review a generated skill package"]
  negative_triggers: ["record a single lesson", "install an existing skill", "write ordinary project documentation"]
  coordinates_with: [knowledge-compiler, knowledge-linter, code-constitution]
  capabilities: ["skill package design", "progressive disclosure", "trigger definition", "skill validation planning"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Skill Generator

Generate a reusable skill package under `.agent/skills/` only from validated, recurring capability evidence routed through `/knowledge` (`operation=generate-skill`) and after passing its mandatory pre-generation approval gate.

## Approval Gate (Hard Stop)

Before executing the `generate` phase or creating files under `.agent/skills/`, stop for **explicit user approval** of the proposed skill ID, ownership boundary, risk tier, triggers, negative triggers, capabilities, and file layout (`approval_gates: before_phase: generate`).

## Generation Gate

1. Confirm the capability recurs across contexts with mature pattern evidence rather than one-off project history.
2. Collect representative positive, negative, and overlap prompts distinguishing the new skill from adjacent owners.
3. Define the public `metadata.id`, `category`, `risk_tier`, `review_interval_days`, `capabilities`, `coordinates_with`, and `platforms` conforming strictly to `.agent/standards/skill.schema.json` (and `.agent/standards/rule.schema.json` for bundled `rules/`).
4. Keep routing metadata and essential workflow concise inside `SKILL.md` (frontmatter <= 1024 bytes, file <= 6144 bytes); place detailed guidance in focused `rules/` or `references/` and deterministic tooling in tested local TypeScript scripts.
5. Cite approved primary sources or tracked internal standards (`source-policy.yml`); remove unsupported guarantees, fake APIs, and implicit package-download invocations.
6. Validate and compile before completion:
   - Schema, freshness, links, and size limits: `npm run validate:skills` and `npm run validate:docs`
   - Compiled agent bundles & machine catalog: `npm run compile:agents` and `npm run catalog:generate`
   - Routing precision & migration-map checks: `npm run validate:routing` and `npm run validate:migration`

## Rejection Conditions

Reject generation when the proposed skill duplicates an existing owner, lacks explicit user approval, omits negative triggers, depends on unverified behavior, fails `skill.schema.json` validation, or contains only generic advice.

Preserve existing public identity and workflow-referenced capabilities during updates. Route evidence/signal extraction to `knowledge-compiler`, audit policy to `knowledge-linter`, and breaking-governance review to `code-constitution`.
