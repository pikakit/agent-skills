---
title: Verification Scripts Reference
summary: Execute declared repo-local validation scripts without implicit package downloads, classify results under the 5-state taxonomy, honor v5 approval and rollback boundaries, and require fresh passing gates.
kind: process
impact: high
tags: [verification, scripts, release-gate]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: Google Engineering Practices Code Author Guide
    url: https://google.github.io/eng-practices/review/developer/
---

# Verification Scripts Reference

## Preconditions

Record the current behavior, target environment, acceptance criteria, and a recoverable baseline before starting. Run only declared repository-local tooling (`npm run ...` or `node --import tsx ...`); never trigger implicit package downloads during verification.

## Procedure

### Built-in Validation

| Check | Local Kit Command | Consumer Repo Fallback |
|-------|-------------------|------------------------|
| Master development checklist | `npm run checklist` | `node --import tsx .agent/scripts/checklist.ts <project> --mode consumer` |
| Full verification | `npm run verify -- . --url <url>` | `node --import tsx .agent/scripts/verify_all.ts <project> --url <url>` |
| TypeScript typecheck | `npm run typecheck` | Local `tsconfig.json` / `npm run typecheck` |
| Test suite | `npm test` | Project's local `npm test` |
| Workflow audit | `npm run audit:workflows` | `node --import tsx .agent/scripts/audit_workflows.ts` |
| Skill audit | `npm run validate:skills` | `node --import tsx .agent/scripts/skill-audit.ts` |
| Documentation integrity | `npm run validate:docs` | `node --import tsx .agent/scripts/validate_docs.ts` |
| Knowledge/source secret scan | `npm run secret:scan -- . --format json` | `node --import tsx .agent/skills/knowledge-compiler/scripts/secret-scanner.ts <project> --format json` |
| Studio data integrity | `npm run validate:data` | `node --import tsx .agent/skills/studio/scripts/validate_data.ts` |
| Problem check | `npm run problem-check -- .` | `node --import tsx .agent/skills/problem-checker/scripts/check_problems.ts <project>` |

### Implemented Domain Auditors (`checklist.ts --mode consumer`)

PikaKit bundles four zero-dependency static domain auditors executed automatically by `checklist.ts` (including consumer repositories via `npm run checklist -- <project> --mode consumer` or `node --import tsx .agent/scripts/checklist.ts <project> --mode consumer`):

| Domain | Script | Notes |
|--------|--------|-------|
| Schema validation | `node --import tsx .agent/skills/data-modeler/scripts/schema_validator.ts <project>` | Audits Prisma/Drizzle/SQL schemas when present |
| UX & accessibility audit | `node --import tsx .agent/skills/design-system/scripts/ux_audit.ts <project>` | Audits UI markup, forms, semantics, and contrast patterns |
| Mobile audit | `node --import tsx .agent/skills/mobile-design/scripts/mobile_audit.ts <project>` | Audits mobile touch targets, viewport, and platform configs |
| SEO check | `node --import tsx .agent/skills/seo-optimizer/scripts/seo_checker.ts <project>` | Audits metadata, canonical links, headings, and structured markup |

When a surface is absent in the target repository, these auditors emit `skipped` (`skipped/not_applicable` or `skipped/not_configured`); optional runtime checks (such as Playwright or Lighthouse) remain `skipped/not_configured` unless installed locally. Absence is never reported as `passed`.

### Script Output Handling & Fix Authority

1. **Run** the declared local script and capture full exit code (`0` = passed, `1` = defect found, `2` = configuration error/timeout/zero applicable checks) and output.
2. **Classify** findings under the canonical 5-state taxonomy (`passed`, `failed`, `skipped`, `error`, `timeout`) and distinguish inner-loop targeted checks from outer-loop repository gates.
3. **Honor v5 Approval & Execution Boundaries:**
   - **Pre-Approval Gates:** Stop for explicit user approval before risky, destructive, schema/auth/config, or unapproved multi-workstream changes.
   - **Approved Execution Runs (`/fix`, `/build`, `/autopilot`):** Execute bounded verified fixes continuously (`max_iterations: 3`) without pausing after every diagnostic check — apply automated fixes only through transactional `problem-checker --fix` or scoped minimal patches backed by Red→Green verification proof, then re-run inner-loop and outer-loop checks.
   - **Read-Only Workflows (`/diagnose`, `/review`, `/think`, `/plan`):** Summarize observed findings and never mutate repository files.

| ❌ VIOLATION | ✅ CORRECT |
|-------------|-----------|
| Running scripts via implicit package downloaders | Run local `npm run ...` or `node --import tsx ...` |
| Ignoring output or turning skips/errors into `passed` | Report exact 5-state status and exit code |
| Mutating files in read-only workflows or skipping hard approval gates | Honor pre-approval gates; execute bounded verified fixes continuously inside approved runs |

### Related

| File | When to Read |
|------|-------------|
| [SKILL.md](../SKILL.md) | Core implementation principles, blast-radius discipline, and pre-completion checks |

## Rollback

Automatic byte-exact rollback applies only to transactional executables with owned pre-write snapshots (such as `problem-checker --fix`). For manual source edits, preserve all unrelated user changes and leave failed diffs inspectable for targeted repair or user decision; never run destructive repository-wide Git reset.

## Exit Gate

Complete only with fresh, reproducible inner-loop and outer-loop evidence using declared local scripts, exact 5-state statuses (`passed`, `failed`, `skipped`, `error`, `timeout`), zero unapproved side effects, and all applicable project checks passing.
