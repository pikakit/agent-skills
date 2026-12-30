# PikaKit Workflow Design Guide (v5.2 — Frontier-Native)

> Authoritative authoring guide for PikaKit workflows. All 20 workflow descriptors live in `.agent/scripts/workflow-catalog.ts` and are rendered deterministically to `.agent/workflows/*.md` via `npm run sync:workflows`.

## 1. Core Principles

1. **Single Source of Truth:** Never hand-edit generated `.agent/workflows/*.md` files. Update `.agent/scripts/workflow-catalog.ts`, then run `npm run sync:workflows` and verify with `npm run audit:workflows`.
2. **Goal + Invariants Over Micromanagement:** Frontier reasoning models perform best with crisp goals, falsifiable completion gates, hard approval boundaries, and Just-In-Time (JIT) / lazy (`on_failure`) skill loading — not rigid multi-page boilerplate.
3. **Zero Duplicate Prose:** Shared execution semantics live once in [execution-protocol.md](../.agent/workflows/references/execution-protocol.md). Generated workflows include only workflow-specific routing, phases/modes, approval stops, mode-specific execution contracts, and falsifiable completion gates.
4. **Consumer Portability First:** Workflows must run cleanly both inside `agent-skill-kit` and in external consumer repos through the 3-tier resolution path (`npm run workflow:resolve -- <id> --auto-context`, external kit CLI with `--project . --auto-context`, or fail-closed `declarative_fallback` from YAML frontmatter and `.agent/catalog.json` with synthetic context parity `risk = risk_tier`, `timeout_long = timeout_minutes >= 60`).

## 2. Three-Tier Taxonomy & Dispatch Kind

Every workflow declares both a `tier` and a `kind`:

| Tier | Purpose | Workflows |
|---|---|---|
| `core` | Primary engineering loop | `/plan`, `/build`, `/autopilot`, `/fix`, `/inspect`, `/validate`, `/launch` |
| `domain` | Focused or vertical specialization | `/api`, `/chronicle`, `/cook`, `/diagnose`, `/game`, `/migrate`, `/mobile`, `/monitor`, `/optimize`, `/stage`, `/studio`, `/think` |
| `meta` | Harness & knowledge governance | `/knowledge` |

- **`kind: pipeline`** (default): Ordered phases (`1. **phase**: ...`) executed sequentially or in waves (including `/migrate` for expand-contract schema, API, and framework upgrades).
- **`kind: modes`**: Disjoint command modes (`- **mode**: ...`), used by `/stage` (`start | verify | status | stop`) and `/knowledge` (`capture | promote | verify | supersede | compile | query | lint | generate`) so mutually exclusive actions are never chained linearly.

## 3. Schema & Contract Requirements

Workflows must validate against [workflow.schema.json](../.agent/standards/workflow.schema.json):

- **Risk & Freshness SLA:** `risk_tier` (`critical` → 90d, `high` → 180d, `standard` → 365d) must match `review_interval_days` and stay fresh against `last_reviewed`.
- **Execution Mode:** `advisory`, `verification` (used by `/validate` for read-only configured checks that reject zero-test passes), `mutation`, `service`, or `deployment` — tailors execution/rollback semantics so advisory and verification workflows never contradict zero-executable check rules or print deployment-rollback boilerplate.
- **Effort Profiles (`effort_profiles` & `min_effort`):** Workflows declare supported `effort_profiles` (`quick`, `standard`, `deep`). Passing `--effort` with an unsupported profile fails closed with exit `2` on single-workflow runs (and clamps with a warning in `--all` mode). Routes declaring `min_effort` skip cleanly as `skipped/effort_below_minimum` when resolved effort is lower.
- **Lazy CLI-First Audits (`load_mode`):** Routes declare `load_mode: 'full'` (default — read `SKILL.md` before first active phase) or `load_mode: 'on_failure'` (execute resolved `recommended_commands` directly and load `SKILL.md` only when an auditor fails or warns).
- **Hard Approval Gates (`approval_gates`):** Required before irreversible or high-blast-radius phases (e.g., `/launch` `deploy`, `/autopilot` `execute`, `/migrate` `expand` & `cutover`, `/api` & `/build` destructive migrations, `/mobile` `release`, `/monitor` `operate`, `/knowledge` `promote`/`generate`).
- **Multi-Entrypoint Skills & Tool Plans:** Use `entrypoints: [...]` (or single `entrypoint`) when a skill exposes multiple local scripts (e.g., `knowledge-compiler`: `['knowledge', 'secret-scan']`; `studio`: `['search', 'validate-data']`). Resolver JSON output emits phase-ordered `execution_plan` and `recommended_commands` (`argv[]` safe for `shell: false`, `read_only`, `load_mode`), plus `--schema` (MCP/function-tool JSON Schema Draft 2020-12), `--list`, `--all`, and `--scope <path>` / `--changed-from <git-ref>` (monorepo affected-workspace narrowing).
- **Strict `conditionExpr`:** `when` validates against strict `conditionExpr` grammar in `workflow.schema.json`: regex-checked predicate strings (`!?key`, `key=value`, `key!=value`, combined with `&&` / `||`) and recursive `{ all, any, not }` objects. Evaluation supports multi-valued context arrays (repeatable `--context key=val`) and fail-closed `!=` / `!key` (unobserved keys evaluate `false`).
- **Side Effects & Platforms:** Required executable entrypoints require `process` in `side_effects`; `deploy` requires `risk_tier: critical`; `network` requires `allow_declared`; required skills must cover the workflow's declared OS platforms.

## 4. Frontier-Native Primitives (Shared Protocol)

All workflows inherit these capabilities from [execution-protocol.md](../.agent/workflows/references/execution-protocol.md):

- **Effort Proportionality (`--effort`), JIT & Lazy Loading:** Scale ceremony via `--effort` + `min_effort`; read `load_mode: full` `SKILL.md` descriptors before their first active phase and execute `load_mode: on_failure` auditors directly via `recommended_commands`.
- **2-Tier Parallel Isolation:** Parallelize read-only fan-out freely; gate mutating fan-out into **Tier A** (`owned_paths` + serialized shared manifests for lightweight disjoint edits) or **Tier B** (`git worktree` + dependency-ordered Merge-Train DAG when concurrent waves run builds, tests, codegen, or DB migrations).
- **Independent Read-Only Verifier Separation:** Mandatory before `complete` on `risk_tier: critical`, `effort: deep`, `/autopilot`, `/migrate`, or auth/DDL edits — spawn a fresh read-only subagent receiving only acceptance criteria, `git diff`, and command outputs (`VERIFIED` / `REJECTED` with `file:line` findings, validated against [verifier-verdict.schema.json](../.agent/standards/verifier-verdict.schema.json) via `npm run workflow:resolve -- --validate-handoff verdict --input - --format json`), or record `verifier_status: single_agent_cold_diff` when subagents are unavailable.
- **Bounded Self-Healing (`max_iterations: 3`):** Require a fresh falsifiable hypothesis or diagnostic delta per retry and trip the circuit breaker on duplicate error fingerprints.
- **Schema-Validated Handoffs & Knowledge Lifecycle:** Long-horizon checkpoint ledgers conform to [checkpoint-ledger.schema.json](../.agent/standards/checkpoint-ledger.schema.json), Independent Read-Only Verifier verdicts conform to [verifier-verdict.schema.json](../.agent/standards/verifier-verdict.schema.json), and non-mutating Candidate Lessons conform to [candidate-lesson.schema.json](../.agent/standards/candidate-lesson.schema.json) (1:1 pipe-compatible with `CaptureInput`). Pre-validate read-only via `npm run workflow:resolve -- --validate-handoff checkpoint|lesson|verdict --input - --format json`. Persist and maintain accepted lessons via `/knowledge`: `capture --input - --apply`, `promote <SIG> --kind <kind> [--provenance accepted_decision] --apply`, `verify <ID> --apply`, `supersede <OLD-ID> --by <NEW-ID> --apply`, `compile --apply`, and `knowledge-linter`.

## 5. Forbidden Patterns (Enforced by CI)

`npm run audit:workflows` and `npm run validate` reject:

- Legacy IDE pseudo-tokens (`@[...]`, `notify_user`) or fake agent personas.
- Implicit package downloads (`npx`) — always use `node --import tsx` or declared local npm scripts.
- Destructive repository recovery (`git reset --hard`, `git clean -f`, `git restore .`) or broad process kills (`taskkill`, `pkill`, `Stop-Process`).
- Unwired or undeclared skill capabilities/entrypoints, duplicate skill routes, invalid `conditionExpr` predicates, or stale generated Markdown (`npm run sync:workflows -- --check`).
