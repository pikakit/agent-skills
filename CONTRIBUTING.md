# Contributing to PikaKit (`agent-skill-kit`)

Thank you for contributing to PikaKit. This repository is governed by fail-closed schema contracts, deterministic artifact generation, and automated verification.

## Prerequisites

- **Node.js:** `>=20.6.0` (required for `node --import tsx`)
- **Clean dependency install:**

```bash
npm ci
```

## Repository Structure & Authoring Contracts

- **Skills (`.agent/skills/`):** Follow [docs/SKILL_DESIGN_GUIDE.md](docs/SKILL_DESIGN_GUIDE.md), [PRODUCTION_RUBRIC.md](.agent/standards/PRODUCTION_RUBRIC.md), and [skill.schema.json](.agent/standards/skill.schema.json). Never hand-edit generated `AGENTS.md` manifests; rebuild them with:
  ```bash
  npm run compile:agents
  ```
- **Workflows (`.agent/workflows/`):** Follow [docs/WORKFLOW_DESIGN_GUIDE.md](docs/WORKFLOW_DESIGN_GUIDE.md) and [workflow.schema.json](.agent/standards/workflow.schema.json). Edit `.agent/scripts/workflow-catalog.ts` (never hand-edit generated `.agent/workflows/*.md`), then sync:
  ```bash
  npm run sync:workflows
  ```
- **Global Rules (`.agent/rules/`):** Must validate against [global-rule.schema.json](.agent/standards/global-rule.schema.json) without duplicating workflow phases or skill procedures.
- **Knowledge Base (`.agent/knowledge/`):** Markdown files are the source of truth. Run capture/compile through `npm run knowledge -- ...` (dry-run by default; pass `--apply` to write) and verify deterministic indexes with `npm run validate:knowledge:generated`.
- **Machine-Readable Catalog:** Regenerate with `npm run catalog:generate` and verify drift with `npm run validate:catalog`.

## Coding & Safety Standards

- Use strict TypeScript (`npm run typecheck` must exit `0`).
- Execute TypeScript scripts via `node --import tsx` or declared `npm run` scripts — never invoke `npx` inside repository scripts or workflows.
- Keep subprocess execution cross-platform (`shell: false`, `windowsHide: true`, explicit timeouts).
- Never commit secrets, tokens, `.env` files, or unredacted fixtures (`npm run validate:secrets` must pass).
- Never convert missing tooling, skipped checks, or operational errors into silent passes.

## Verification Before Opening a Pull Request

Run the full validation suite locally before opening or updating a PR:

```bash
npm run validate
```

For targeted inner-loop checks during development:

```bash
npm run typecheck
npm test
npm run validate:skills
npm run audit:workflows
npm run validate:docs
npm run validate:secrets
```

## Pull Request Checklist

- Changes are focused and follow existing conventions.
- All generated artifacts (`compile:agents`, `sync:workflows`, `catalog:generate`, knowledge indexes) are up to date.
- `npm run validate` passes cleanly with exit code `0`.
- Documentation and links are updated when behavior, scripts, or contracts change.
- Security issues are reported privately per [SECURITY.md](SECURITY.md), never in public PRs or issues.
