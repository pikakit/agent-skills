<div align="center">

<h1>
  <img src="./assets/logo.png" width="48" align="center" alt="PikaKit Logo" style="vertical-align: middle; margin-right: 10px;" />
  PIKA<span style="color: #c0ff00;">KIT</span>
</h1>

### Deterministic Routing, Zero-Dep Verification & Evidence-Backed Memory for AI Coding Agents

**Ship verifiable code across any AI coding environment with one canonical `.agent/` harness, `12.3 KB` of always-on context, and zero consumer dependencies.**

[![npm](https://img.shields.io/badge/npm-v4.0.2-7c3aed?style=for-the-badge&logo=npm&logoColor=white&labelColor=18181b)](https://www.npmjs.com/package/pikakit)
[![Skills](https://img.shields.io/badge/55_skills-06b6d4?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![Workflows](https://img.shields.io/badge/20_workflows-10b981?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![Runtime](https://img.shields.io/badge/19_zero--dep_.mjs-f59e0b?style=for-the-badge&labelColor=18181b)](.agent/runtime/manifest.json)
[![Validation](https://img.shields.io/badge/17_CI_gates-3178c6?style=for-the-badge&labelColor=18181b)](.agent/scripts/validate-all.ts)

```bash
npx pikakit
```

Auto-detects active AI coding environments interactively — generates native skills, slash commands, governance rules, and non-clobbering `AGENTS.md` bridges from `.agent/` with zero IDE extension required.

</div>

---

## What's New in PikaKit v4.0.2

**PikaKit v4.0.2** strips out IDE extension overhead and ships as a pure CLI, zero-dependency runtime, and tool-native MCP harness built for deterministic software engineering:

- **Pure CLI & Zero-Dep Runtime — Zero IDE Extension Bloat:** Permanently removed the legacy IDE extension package, CDP command/shortcut patching, and the interactive extension install prompt from `npx pikakit`.
- **44.7% Smaller CLI Package:** The `pikakit` npm tarball dropped from `91.8 kB` (35 files) to **`50.8 kB`** (32 files) — faster cold `npx pikakit` runs and a minimal supply-chain footprint.
- **19 Prebuilt Zero-Dep `.agent/runtime/*.mjs` Bundles (`877.9 KB` + 14 Shared Chunks):** Run workflow routing, Knowledge Plane CLI/linter, secret scanning, and every domain verifier with bare **Node.js `>= 20.6.0`** — zero `tsx`, `ajv`, `yaml`, or `node_modules` in consumer repositories, at **2.3×–3.5× faster** cold start across JS/TS, Python, Go, Rust, and Flutter codebases.
- **59.4% Leaner Always-On Context (`12.3 KB`):** `AGENTS.md` (`3 KB`) + 3 `always_on` rules (`9.3 KB`), with heavy orchestration and ingest rules loaded strictly on demand (`model_decision`). Paired with the **2-Tier Execution Protocol** (`3.5 KB` Core + `5.1 KB` Orchestration) and **Fast-Path Bypass** for single-file edits.
- **Tool-Native Stdio MCP Server (`pikakit mcp`):** Zero-dep JSON-RPC 2.0 stdio server exposing 5 schema-typed tools (`resolve_workflow`, `run_verifiers`, `query_knowledge`, `lint_knowledge`, `validate_handoff`) over 100% pure `stdout`.
- **Evidence-Backed Knowledge Plane v1 (Preserved 100% Across Updates):** Authoritative Markdown under `.agent/knowledge/` with BM25 retrieval (Vietnamese NFD diacritic folding + camelCase/path tokenization), SHA-256 tamper verification on immutable `evidence/*.yaml`, token-owned `.knowledge.lock` transactions, secret prefiltering, and non-destructive upgrade guarantees.

---

## Why PikaKit? Replace Prompt Hope with Deterministic Proof

Prompt-heavy agent setups waste context tokens on verbose personas and rely on probabilistic "the model thinks it checked" claims. **PikaKit** replaces guesswork with tight context budgets, schema-validated routing, fail-closed exit-code verifiers, and tamper-checked project memory.

| Engineering Dimension | Measured in PikaKit v4.0.2 | Impact on Real Repositories |
|---|---|---|
| **Always-On Context Budget** | **`12.3 KB`** (`59.4%` leaner: `AGENTS.md` `3 KB` + 3 `always_on` rules `9.3 KB`) | Preserves context headroom for code; heavy policies load strictly via `model_decision` |
| **2-Tier Execution Protocol** | **`3.5 KB` Core** + **`5.1 KB` Orchestration** + Fast-Path Bypass | Simple edits skip ceremony; complex multi-workstream runs enforce worktrees, checkpoints, and independent verification |
| **Zero-Dep Consumer Runtime** | **19 `.agent/runtime/*.mjs`** bundles (`877.9 KB` + 14 chunks) | Runs on bare **Node.js `>= 20.6.0`** in JS/TS, Python, Go, Rust, and Flutter repos — **2.3×–3.5× faster** cold start, zero `node_modules` |
| **CLI Distribution Footprint** | **`50.8 kB`** tarball (32 files, **44.7% smaller** than `91.8 kB` / 35 files) | Pure CLI & runtime with zero IDE extension packaging or shortcut patching |
| **Deterministic Routing** | **100.0% top-1 / 100.0% top-3** (64 skill + 49 workflow cases) | Verified across English & Vietnamese paraphrases, failure symptoms, overlaps, and negative traps |
| **Executable Verification** | **17 typed entrypoints** + hybrid native linters (`ruff`, `go vet`, `cargo clippy`, `dart analyze`) | Fail-closed exit codes (`0` pass, `1` defect, `2` config error) — zero silent passes |
| **Tool-Native MCP Server** | **`pikakit mcp`** (zero-dep JSON-RPC 2.0 stdio, pure `stdout`) | Exposes 5 Draft 2020-12 schema-typed tools directly to any MCP-compatible IDE or CLI |
| **Evidence-Backed Memory** | **Knowledge Plane v1** (BM25 + SHA-256 `evidence/*.yaml` + `.knowledge.lock`) | Captures verified ADRs and gotchas, blocks secret leaks, and survives kit upgrades untouched |
| **CI & Empirical Proof** | **`17/17` CI gates · `142/142` kit tests · `35/35` CLI tests · `12/12` A/B PASS** | Every schema, route, doc link, secret check, and runtime bundle is verified before release |

---

## Architecture Overview

<div align="center">
<img src="./assets/architecture.png" width="600" alt="PikaKit Architecture — One-Read Discovery, Deterministic Routing, Zero-Dep Runtime, and Knowledge Plane" />
</div>

```text
One-Read Discovery:  AGENTS.md (3 KB) · llms.txt (5.8 KB) · .agent/catalog.json (single-read manifest)
        │
        ▼
Deterministic Route: workflow-resolver.mjs (--auto-context, --effort, --scope, --max-full-skills, --with-knowledge)
        │
        ├──► Skills (JIT):      55 public (58 total) Descriptor v2 skills · 202 focused rules · 17 typed entrypoints
        ├──► Runtime (0-dep):   19 .agent/runtime/*.mjs bundles + hybrid native linters + pikakit mcp (5 tools)
        └──► Memory (BM25):     .agent/knowledge/ (SHA-256 evidence, transactional rollback, secret prefilter)
```

---

## The 5 Architectural Pillars

### 1. Progressive-Disclosure Skills (Descriptor v2)

- **55 public (`58` total) skills** (including 3 nested sub-skills under `debug-pro`), **202 focused rules**, and **17 typed executable entrypoints** declaring explicit `read_only` and `args_template` contracts.
- Enforces **progressive disclosure**: every `SKILL.md` stays compact (`<= 6 KiB`), generated skill manifests separate **Mandatory / Reference / Deprecated** rules, and individual `rules/*.md` files load only when the task requires them.
- Validated against PikaKit's strict Draft 2020-12 JSON Schema ([`.agent/standards/skill.schema.json`](.agent/standards/skill.schema.json)).
- **Production engineering depth:** Next.js 15/16 async request APIs & `proxy.ts`, React 19.2, Tailwind v3/v4 version-aware guardrails, TypeScript 6 readiness, Cloudflare Workers / SQLite Durable Objects / D1 / Wrangler audits, MCP tool protocols, AI engineering & evals, OWASP ASVS / Agentic security, mobile HIG / Material 3, and 2D/3D/WebGPU game budgets.

### 2. Schema-Validated Workflows & 2-Tier Execution Protocol (20 Workflows)

Every workflow conforms to [`.agent/standards/workflow.schema.json`](.agent/standards/workflow.schema.json) and resolves deterministically via zero-dep [`workflow-resolver.mjs`](.agent/runtime/workflow-resolver.mjs) (or source [`workflow-resolver.ts`](.agent/scripts/workflow-resolver.ts)):

| Category | Workflows |
|---|---|
| **Build & Change** | `/think`, `/plan`, `/build`, `/cook`, `/fix`, `/api`, `/mobile`, `/game`, `/studio`, `/chronicle` |
| **Verify & Diagnose** | `/diagnose`, `/inspect`, `/validate`, `/optimize`, `/stage` |
| **Scale, Release & Memory** | `/autopilot`, `/migrate` *(dual approval gates)*, `/launch`, `/monitor`, `/knowledge` |

**Execution Controls:**
- **Fast-Path Bypass:** Plain Q&A or `<= 1`-file non-critical edits skip multi-phase ceremony and run a single targeted check.
- **2-Tier Protocol:** Everyday workflows load [`execution-core.md`](.agent/workflows/references/execution-core.md) (`3.5 KB`); high-risk or multi-workstream runs add [`execution-orchestration.md`](.agent/workflows/references/execution-orchestration.md) (`5.1 KB`: Tier A `owned_paths` vs Tier B `git worktree` merge-train, Independent Read-Only Verifier, Checkpoint Ledger). Unified specification: [`execution-protocol.md`](.agent/workflows/references/execution-protocol.md).
- **Effort & Context Caps:** `--effort quick|standard|deep`, `--max-full-skills <N>` (demotes overflow read-only routes to `load_mode: on_failure`), `--scope <path>` / `--changed-from <git-ref>` monorepo narrowing, and `--with-knowledge --task <text>` (injects a `<= 2 KB` BM25 context pack).
- **Machine Handoff Contracts:** Pre-validate structured JSON handoffs with `--validate-handoff checkpoint|lesson|verdict --input -` against [`checkpoint-ledger.schema.json`](.agent/standards/checkpoint-ledger.schema.json), [`candidate-lesson.schema.json`](.agent/standards/candidate-lesson.schema.json), and [`verifier-verdict.schema.json`](.agent/standards/verifier-verdict.schema.json).
- **Evidence-Bound Execution Receipt:** Closes completed runs with a 3-line fact-only receipt listing only skills actually read and exit codes actually observed.

### 3. Zero-Dep Runtime, Hybrid Linters & Tool-Native MCP (19 `.mjs` Bundles)

Every consumer runtime tool compiles deterministically via [`build-runtime.ts`](.agent/scripts/build-runtime.ts) (`esbuild`, `877.9 KB` + 14 shared chunks) into `.agent/runtime/*.mjs` — executable with bare **Node.js `>= 20.6.0`** on Windows, Linux, and macOS with zero `node_modules`:

- **Orchestration & Preview:** `workflow-resolver.mjs`, `checklist.mjs`, `verify_all.mjs`, `auto_preview.mjs`
- **Knowledge & Secrets:** `knowledge.mjs`, `audit_knowledge.mjs`, `secret-scanner.mjs` (scans `.env*`, `.dev.vars*`, `.pem`, `.key`, `id_rsa`, DB URIs, and API tokens)
- **Domain Static Verifiers:** `security_audit.mjs`, `wrangler_audit.mjs`, `nextjs_audit.mjs`, `ts_hygiene_audit.mjs`, `api_contract_audit.mjs`, `schema_validator.mjs`, `ux_audit.mjs`, `seo_checker.mjs`, `mobile_audit.mjs`, `check_problems.mjs`, `studio_search.mjs`, `studio_validate_data.mjs`
- **Hybrid Native Linters (Consumer Mode):** Automatically runs `ruff`, `go vet`, `cargo clippy`, and `dart analyze` when matching project manifests and local binaries are present (reports clean `skipped/not_configured` otherwise).
- **Stdio MCP Server (`pikakit mcp`):** Exposes 5 schema-typed tools (`resolve_workflow`, `run_verifiers`, `query_knowledge`, `lint_knowledge`, `validate_handoff`) over JSON-RPC 2.0 stdio with pure `stdout` and automatic preference for `.agent/runtime/*.mjs`.

### 4. Evidence-Backed Knowledge Plane v1

Authoritative Markdown lives under [`.agent/knowledge/`](.agent/knowledge/_index.md); compiled artifacts (`catalog.json`, `graph.json`, compact `lexical-index.json`) are disposable derivatives rebuilt deterministically:

- **Dry-run by default:** `--apply` runs inside a token-owned `.knowledge.lock` transaction with embedded secret prefiltering and byte-exact rollback on error.
- **Full Lifecycle CLI:** `capture` (stdin JSON, 1:1 compatible with `Candidate Lesson`), `promote` (`--provenance accepted_decision` with automatic signal supersession), `verify`, `supersede`, `compile` (`--apply` / `--check`), `status`, `query`, and byte-budgeted `context`.
- **Hardened Retrieval & Integrity Linter:** Prototype-safe BM25 (`Object.hasOwn`), Vietnamese NFD diacritic folding + camelCase/path tokenization, open-contradiction exclusion, SHA-256 tamper verification on immutable `evidence/*.yaml`, and `[STALE — last verified YYYY-MM-DD]` surfacing for aging ADRs and invariants.
- **100% Upgrade-Safe:** Installing or updating PikaKit via `npx pikakit` never overwrites existing `.agent/knowledge/` records.

```bash
# Execute directly with bare Node.js (zero tsx) — or use `npm run knowledge -- ...` inside this repo
node .agent/runtime/knowledge.mjs status --format json
node .agent/runtime/knowledge.mjs capture --input - --apply --format json
node .agent/runtime/knowledge.mjs promote SIG-001 --kind decision --provenance accepted_decision --apply --format json
node .agent/runtime/knowledge.mjs verify ADR-001 --apply --format json
node .agent/runtime/knowledge.mjs supersede ADR-001 --by ADR-002 --apply --format json
node .agent/runtime/knowledge.mjs compile --apply --format json
node .agent/runtime/audit_knowledge.mjs --format json
```

### 5. Modular Governance Rules, 17-Gate CI & Empirical A/B Benchmark

**5 focused global governance rules** under `.agent/rules/` — **3 `always_on` (`9.3 KB`) + 2 `model_decision` (`9.9 KB`, loaded strictly on demand)**:

| Policy | Trigger | Scope |
|---|---|---|
| **Core Safety & Authority Policy** | `always_on` | Authority hierarchy, non-destructive defaults, and irreversible-action boundaries |
| [`code-rules.md`](.agent/rules/code-rules.md) | `always_on` | Source mutation, fail-closed verification, lazy audits, and receipt invariants |
| [`dynamic-skill-detection.md`](.agent/rules/dynamic-skill-detection.md) | `always_on` | 3-tier workflow/skill resolution and fail-closed routing contract |
| [`autopilot.md`](.agent/rules/autopilot.md) | `model_decision` | Multi-workstream isolation and `/autopilot` execution boundaries |
| [`auto-knowledge-ingest.md`](.agent/rules/auto-knowledge-ingest.md) | `model_decision` | Evidence-backed capture preconditions and exit gates |

**Continuous Verification & Benchmarking:**
- `npm run validate` runs all **17 CI validation gates** (`typecheck`, `142/142` kit tests, Studio data, documentation links, secret scan, rules, knowledge, generated knowledge, workflows, workflow sync, `58` skills / `202` rules, `100.0%` skill routing, `100.0%` workflow routing, migration map, compiled agents, catalog + `SKILL_INDEX.md`, and deterministic `.agent/runtime/` bundles).
- `npm run eval:ab` ([`eval-ab.ts`](.agent/scripts/eval-ab.ts) + [`ab-benchmark.json`](.agent/evals/ab-benchmark.json)) runs **12 real-world defect and polyglot scenarios**, verifying **`12/12 PASS`** detection accuracy, `2.3×–3.5×` cold-start speedup (`.mjs` vs `tsx`), and context-budget compliance, with `--compare <baselineJson> <kitJson>` for controlled A/B model evaluation.

---

## Quick Start

### Prerequisites

- **Node.js `>= 20.6.0`** (executes all prebuilt `.agent/runtime/*.mjs` bundles directly with zero extra packages; `tsx` is only needed when authoring `.ts` sources inside this repository).
- **Any AI Coding IDE or CLI:** PikaKit auto-detects active environments during interactive setup and keeps `.agent/` as the canonical single source of truth.

### Option 1 — Install into Any Project via the Companion CLI (Recommended)

```bash
# Interactive setup — auto-detects active AI coding environments
npx pikakit

# Non-interactive CI / agent-first install (pure JSON output)
npx pikakit add pikakit/agent-skills --yes --format json

# Start the zero-dep stdio MCP server for native tool calling
npx pikakit mcp
```

See the companion CLI repository (**[`add-skill-kit`](https://github.com/pikakit/add-skill-kit)**) for full CLI flags, `--agents <csv>` targeting, and MCP configuration.

### Option 2 — Clone & Validate This Repository Locally

```bash
git clone https://github.com/pikakit/agent-skills.git
cd agent-skills
npm ci
npm run validate   # 17/17 CI gates (typecheck, 142 tests, 100% routing, runtime check)
npm run eval:ab    # 12/12 PASS defect & cold-start benchmark (.mjs vs tsx)
```

### Everyday Consumer & Maintainer Commands

```bash
# Resolve any workflow with effort profile, monorepo scope, skill cap, and knowledge context
node .agent/runtime/workflow-resolver.mjs build --auto-context --effort standard --max-full-skills 3 --with-knowledge --task "Add auth" --format json

# Emit Draft 2020-12 JSON Schema for MCP / function-calling integration
node .agent/runtime/workflow-resolver.mjs --schema

# Run consumer verification suite against any external repo (JS/TS/Python/Go/Rust/Flutter)
node .agent/runtime/checklist.mjs --mode consumer /path/to/repo --format json

# Preview or check release version synchronization (dry-run by default)
node --import tsx .agent/scripts/version-sync.ts --check --format json
```

---

## Safety, Documentation & Governance

- **Non-destructive by default:** Upgrades preserve `.agent/knowledge/` 100%, never clobber existing `AGENTS.md` files, prefilter secrets before disk writes, and require explicit confirmation for destructive actions.
- [`AGENTS.md`](AGENTS.md) — Compact universal entry contract (`3 KB`)
- [`llms.txt`](llms.txt) — Machine-readable overview & 20-workflow map (`<= 6 KiB`)
- [`.agent/catalog.json`](.agent/catalog.json) — Single-read JSON manifest of all skills, workflows, entrypoints, and rules
- [`docs/README.md`](docs/README.md) — Full documentation catalog ([`SKILL_DESIGN_GUIDE.md`](docs/SKILL_DESIGN_GUIDE.md), [`WORKFLOW_DESIGN_GUIDE.md`](docs/WORKFLOW_DESIGN_GUIDE.md), [`PRODUCTION_RUBRIC.md`](.agent/standards/PRODUCTION_RUBRIC.md))
- [`CONTRIBUTING.md`](CONTRIBUTING.md) & [`SECURITY.md`](SECURITY.md) — Contribution quality gates and vulnerability disclosure policy

## License

MIT — see [`LICENSE`](LICENSE).

---

<div align="center">

**PikaKit v4.0.2** · 55 Public (58 Total) Skills · 20 Workflows · 17 Entrypoints · 5 Rules

[Star on GitHub](https://github.com/pikakit/agent-skills) · [Install via npm](https://www.npmjs.com/package/pikakit) · [Companion CLI](https://github.com/pikakit/add-skill-kit) · [pikakit.com](https://pikakit.com)

</div>
