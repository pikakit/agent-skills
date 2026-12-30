<div align="center">

<h1>
  <img src="./assets/logo.png" width="48" align="center" alt="PikaKit Logo" style="vertical-align: middle; margin-right: 10px;" />
  PIKA<span style="color: #c0ff00;">KIT</span>
</h1>

### The Frontier Agent Skill Kit — Deterministic Routing, Zero-Dep Verification & Evidence-Backed Project Memory

**Built for frontier reasoning models (Gemini, Claude, GPT/Codex) across Antigravity, Claude Code, Codex, Cursor, Windsurf, Gemini CLI, and GitHub Copilot.**

[![npm](https://img.shields.io/badge/npm-v4.0.0-7c3aed?style=for-the-badge&logo=npm&logoColor=white&labelColor=18181b)](https://www.npmjs.com/package/pikakit)
[![Skills](https://img.shields.io/badge/55_skills-06b6d4?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![Workflows](https://img.shields.io/badge/20_workflows-10b981?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![Runtime](https://img.shields.io/badge/19_zero--dep_.mjs-f59e0b?style=for-the-badge&labelColor=18181b)](.agent/runtime/manifest.json)
[![Validation](https://img.shields.io/badge/17_CI_gates-3178c6?style=for-the-badge&labelColor=18181b)](.agent/scripts/validate-all.ts)

```bash
npx pikakit
```

Works with **Antigravity · Claude Code · Codex · Cursor · Windsurf · Gemini CLI · GitHub Copilot · Cline · Roo Code**

</div>

---

## Why PikaKit for Frontier Models?

Frontier models do not need verbose persona prompts or repetitive checklists — they need **tight context budgets, schema-validated routing, deterministic exit-code verifiers, and trustworthy project memory**.

PikaKit replaces probabilistic "the model thinks it checked" with a **Frontier v6.0** engineering harness:

| Dimension | Measured in PikaKit v6.0 | Why It Matters for Frontier Models |
|---|---|---|
| **Always-On Context Budget** | **`12.3 KB`** (~3.1k tokens: `AGENTS.md` + 3 `always_on` rules) | Under 1.5% of a 200K window (0.3% of 1M); heavy rules load only via `model_decision` |
| **2-Tier Execution Protocol** | **`3.5 KB` Core** + **`5.1 KB` Orchestration** | Fast-path bypass & slim core for `/cook`/`/fix`; full worktree & verifier protocol only for `/autopilot`/`/migrate`/`/build` |
| **Zero-Dep Consumer Runtime** | **19 prebuilt `.agent/runtime/*.mjs`** bundles (`esbuild`) | Runs via bare `node` in **Python, Go, Rust, Flutter, and JS/TS repos** — zero `tsx`/`ajv`/`yaml` install, **2.3×–3.5× faster** |
| **Routing Accuracy** | **100.0% top-1 / 100.0% top-3** (64 skill + 49 workflow cases) | Validated across English & Vietnamese paraphrases, symptoms, overlaps, and negative traps |
| **Executable Verification** | **17 typed entrypoints** + hybrid native linters (`ruff`, `go vet`, `clippy`, `dart`) | Fail-closed exit codes (`0` pass, `1` defect, `2` config error) — zero silent passes |
| **Tool-Native MCP Bridge** | **`pikakit mcp`** (zero-dep JSON-RPC 2.0 stdio server) | 5 schema-typed tools (`resolve_workflow`, `run_verifiers`, `query_knowledge`, `lint_knowledge`, `validate_handoff`) |
| **Evidence-Backed Memory** | **Knowledge Plane v1** (BM25 + SHA-256 evidence + `.knowledge.lock`) | Captures verified project ADRs/gotchas; filters contradictions, staleness, and secrets before disk write |

---

## Architecture Overview

<div align="center">
<img src="./assets/architecture.png" width="600" alt="PikaKit Architecture — Universal Discovery, Deterministic Routing, Zero-Dep Runtime & Knowledge Plane" />
</div>

```text
One-Read Discovery:  AGENTS.md (3 KB) · llms.txt (5.8 KB) · .agent/catalog.json (1-read manifest)
        │
        ▼
Deterministic Route: workflow-resolver.mjs (--auto-context, --effort, --scope, --max-full-skills, --with-knowledge)
        │
        ├──► Skills (JIT):     55 public (58 total) Descriptor v2 skills (load_mode: full | on_failure)
        ├──► Runtime (0-dep):  19 .agent/runtime/*.mjs verifiers + hybrid native linters + pikakit mcp
        └──► Memory (BM25):    .agent/knowledge/ (SHA-256 evidence, transactional rollback, secret prefilter)
```

---

## The 5 Frontier Pillars

### 1. Progressive-Disclosure Skills (`agentskills.io`-Compatible Descriptor v2)

- **55 public (58 total) skills** (including 3 nested sub-skills under `debug-pro`), **202 focused rules**, and **17 typed executable entrypoints** declaring explicit `read_only` and `args_template` metadata.
- Follows the **progressive-disclosure** principle: `SKILL.md` stays compact (`<= 6 KiB`), generated `AGENTS.md` manifests separate **Mandatory / Reference / Deprecated** rules, and individual `rules/*.md` files load only when relevant.
- Supports optional `agentskills.io` open-standard top-level fields (`license`, `compatibility`, `allowed-tools`) alongside PikaKit's strict Draft 2020-12 schema ([`.agent/standards/skill.schema.json`](.agent/standards/skill.schema.json)).
- **2026 technical depth:** Next.js 15/16 async request APIs & `proxy.ts`, React 19.2, Tailwind v3/v4 version-aware guardrails, TypeScript 6 readiness, Cloudflare Workers / SQLite Durable Objects / D1 / Wrangler audits, MCP `2025-11-25`, AI engineering & evals, OWASP ASVS / Agentic Top 10, mobile HIG / Material 3, and 2D/3D/WebGPU game budgets.

### 2. Schema-Validated Workflows & 2-Tier Protocol (20 Workflows)

Every workflow is governed by [`.agent/standards/workflow.schema.json`](.agent/standards/workflow.schema.json) and routed cleanly via [`workflow-resolver.ts`](.agent/scripts/workflow-resolver.ts) (or zero-dep [`workflow-resolver.mjs`](.agent/runtime/workflow-resolver.mjs)):

| Category | Workflows |
|---|---|
| **Build & Change** | `/think`, `/plan`, `/build`, `/cook`, `/fix`, `/api`, `/mobile`, `/game`, `/studio`, `/chronicle` |
| **Verify & Diagnose** | `/diagnose`, `/inspect`, `/validate`, `/optimize`, `/stage` |
| **Scale, Release & Memory** | `/autopilot`, `/migrate` *(dual approval gates)*, `/launch`, `/monitor`, `/knowledge` |

**Frontier v6.0 Execution Controls:**
- **Fast-Path Bypass:** Plain Q&A or `<= 1`-file non-critical edits skip workflow ceremony and run a single targeted check.
- **2-Tier Protocol:** Lightweight workflows load [`execution-core.md`](.agent/workflows/references/execution-core.md) (`3.5 KB`); high-risk/multi-workstream runs add [`execution-orchestration.md`](.agent/workflows/references/execution-orchestration.md) (`5.1 KB`: Tier A `owned_paths` vs Tier B `git worktree` merge-train, Independent Read-Only Verifier, Checkpoint Ledger). Unified reference: [`execution-protocol.md`](.agent/workflows/references/execution-protocol.md).
- **Effort & Context Caps:** `--effort quick|standard|deep`, `--max-full-skills <N>` (demotes overflow read-only routes to `load_mode: on_failure`), `--scope <path>` / `--changed-from <git-ref>` monorepo narrowing, and `--with-knowledge --task <text>` (injects a `<= 2 KB` BM25 context pack).
- **Machine Handoff Contracts:** Pre-validate JSON handoffs via `--validate-handoff checkpoint|lesson|verdict --input -` against [`checkpoint-ledger.schema.json`](.agent/standards/checkpoint-ledger.schema.json), [`candidate-lesson.schema.json`](.agent/standards/candidate-lesson.schema.json), and [`verifier-verdict.schema.json`](.agent/standards/verifier-verdict.schema.json).
- **Evidence-Bound Execution Receipt:** Closes completed runs with a 3-line fact-only receipt (zero `INIT → RUNNING` theater; only actually read skills and observed exit codes).

### 3. Zero-Dep Runtime & Deterministic Verifiers (19 `.mjs` Bundles)

Every consumer runtime script compiles deterministically via [`build-runtime.ts`](.agent/scripts/build-runtime.ts) (`esbuild`, shared chunks) into `.agent/runtime/*.mjs` — runnable with bare **`node`** on Windows, Linux, and macOS with zero `node_modules`:

- **Orchestration & Preview:** `workflow-resolver.mjs`, `checklist.mjs`, `verify_all.mjs`, `auto_preview.mjs`
- **Knowledge & Secrets:** `knowledge.mjs`, `audit_knowledge.mjs`, `secret-scanner.mjs` (scans `.env*`, `.dev.vars*`, `.pem`, `.key`, `id_rsa`, DB URIs, tokens)
- **Domain Static Verifiers:** `security_audit.mjs`, `wrangler_audit.mjs`, `nextjs_audit.mjs`, `ts_hygiene_audit.mjs`, `api_contract_audit.mjs`, `schema_validator.mjs`, `ux_audit.mjs`, `seo_checker.mjs`, `mobile_audit.mjs`, `check_problems.mjs`, `studio_search.mjs`, `studio_validate_data.mjs`
- **Hybrid Native Linters (Consumer Mode):** Automatically invokes `ruff`, `go vet`, `cargo clippy`, and `dart analyze` when matching project manifests and local binaries exist (clean `skipped/not_configured` otherwise).

### 4. Evidence-Gated Knowledge Plane v1

Authoritative Markdown lives under [`.agent/knowledge/`](.agent/knowledge/_index.md); compiled artifacts (`catalog.json`, `graph.json`, compact `lexical-index.json`) are disposable derivatives rebuilt deterministically:

- **Dry-run by default**; `--apply` runs inside a token-owned `.knowledge.lock` transaction with embedded secret prefiltering and byte-exact rollback.
- **Full Lifecycle CLI:** `capture` (stdin JSON, 1:1 pipe-compatible with `Candidate Lesson`), `promote` (with `--provenance accepted_decision` and automatic signal supersession), `verify`, `supersede`, `compile` (`--apply` / `--check`), `status`, `query`, and byte-bounded `context`.
- **Hardened Retrieval & Linter:** Prototype-safe BM25 (`Object.hasOwn`), path/camelCase/Vietnamese NFD diacritic folding, open-contradiction exclusion, SHA-256 tamper verification of immutable `evidence/*.yaml`, and explicit `[STALE — last verified YYYY-MM-DD]` surfacing for durable ADRs/invariants.

```bash
# Run with bare node (zero tsx) via prebuilt runtime — or `npm run knowledge -- ...` inside this repo
node .agent/runtime/knowledge.mjs status --format json
node .agent/runtime/knowledge.mjs capture --input - --apply --format json
node .agent/runtime/knowledge.mjs promote SIG-001 --kind decision --provenance accepted_decision --apply --format json
node .agent/runtime/knowledge.mjs verify ADR-001 --apply --format json
node .agent/runtime/knowledge.mjs supersede ADR-001 --by ADR-002 --apply --format json
node .agent/runtime/knowledge.mjs compile --apply --format json
node .agent/runtime/audit_knowledge.mjs --format json
```

### 5. Modular Governance Rules & 17-Gate CI + A/B Eval Harness

5 focused global rules under `.agent/rules/` — **3 `always_on` (`9.3 KB`) + 2 `model_decision` (`9.9 KB`, loaded on demand)**:

| File | Trigger | Scope |
|---|---|---|
| [`GEMINI.md`](.agent/rules/GEMINI.md) | `always_on` | Authority hierarchy, safety, and irreversible-action boundaries |
| [`code-rules.md`](.agent/rules/code-rules.md) | `always_on` | Source mutation, verification, lazy audits, and receipt invariants |
| [`dynamic-skill-detection.md`](.agent/rules/dynamic-skill-detection.md) | `always_on` | 3-tier workflow/skill resolution and fail-closed contract |
| [`autopilot.md`](.agent/rules/autopilot.md) | `model_decision` | Multi-workstream isolation and `/autopilot` boundaries |
| [`auto-knowledge-ingest.md`](.agent/rules/auto-knowledge-ingest.md) | `model_decision` | Evidence-backed capture preconditions and exit gates |

**Verification & Empirical Benchmarking:**
- `npm run validate` runs all **17 CI gates** in parallel (`typecheck`, `142` automated tests, Studio data, `367` docs, `551`-file secret scan, rules, knowledge, generated knowledge, workflows, workflow sync, `58` skills / `202` rules, skill routing `100%/100%`, workflow routing `100%/100%`, migration map, compiled agents, catalog + `SKILL_INDEX.md`, and deterministic `.agent/runtime/` bundles).
- `npm run eval:ab` ([`eval-ab.ts`](.agent/scripts/eval-ab.ts) + [`ab-benchmark.json`](.agent/evals/ab-benchmark.json)) executes **12 real-world defect & polyglot scenarios**, verifying `12/12` detection accuracy, measuring `tsx` vs `.mjs` cold-start speedup (`2.3×` total, `3.0×–3.5×` per verifier), tracking context-budget bytes, and supporting `--compare <baselineJson> <kitJson>` for live LLM A/B evaluation.

---

## Quick Start

### Prerequisites
- **Node.js `>= 20.6.0`** (runs `.agent/runtime/*.mjs` directly with zero extra packages; `tsx` is only required for authoring `.ts` sources inside this repo).
- **Any Frontier AI IDE or CLI:** Antigravity, Claude Code, Codex, Cursor, Windsurf, Gemini CLI, GitHub Copilot, Cline, or Roo Code.

### Option 1 — Install into Any Project via Companion CLI (Recommended)

```bash
# Interactive multi-agent install (Antigravity, Claude Code, Codex, Gemini CLI, Windsurf, Cursor)
npx pikakit

# Non-interactive CI / agent-first install (pure JSON output)
npx pikakit add pikakit/agent-skills --yes --no-extension --format json

# Start the zero-dep stdio MCP server for native tool calling
npx pikakit mcp
```

See the companion CLI repository (**[`add-agent-skill-kit`](https://github.com/pikakit/add-skill-kit)**) for native multi-agent adapter paths and MCP client configs.

### Option 2 — Clone & Validate Locally

```bash
git clone https://github.com/pikakit/agent-skills.git
cd agent-skills
npm ci
npm run validate   # 17/17 gates (typecheck, 142 tests, 100% routing, runtime check)
npm run eval:ab    # 12-task A/B defect & latency benchmark (tsx vs .mjs)
```

### Key Maintainer & Consumer Commands

```bash
# Resolve any workflow with effort, monorepo scope, skill cap, and knowledge context
node .agent/runtime/workflow-resolver.mjs build --auto-context --effort standard --max-full-skills 3 --with-knowledge --task "Add auth" --format json

# Emit Draft 2020-12 MCP / function-tool JSON Schema
node .agent/runtime/workflow-resolver.mjs --schema

# Run consumer verification suite against any external repo (JS/TS/Python/Go/Rust/Flutter)
node .agent/runtime/checklist.mjs --mode consumer /path/to/repo --format json

# Safely preview or apply a release version sync (dry-run by default)
node --import tsx .agent/scripts/version-sync.ts --check --format json
```

---

## Documentation & Governance

- [`AGENTS.md`](AGENTS.md) — Compact cross-IDE universal entry contract (`<= 3 KiB`)
- [`llms.txt`](llms.txt) — Machine-readable overview & 20-workflow map (`<= 6 KiB`)
- [`.agent/catalog.json`](.agent/catalog.json) — Single-read JSON manifest of all skills, workflows, entrypoints, and rules
- [`docs/README.md`](docs/README.md) — Full documentation catalog ([`SKILL_DESIGN_GUIDE.md`](docs/SKILL_DESIGN_GUIDE.md), [`WORKFLOW_DESIGN_GUIDE.md`](docs/WORKFLOW_DESIGN_GUIDE.md), [`PRODUCTION_RUBRIC.md`](.agent/standards/PRODUCTION_RUBRIC.md))
- [`CONTRIBUTING.md`](CONTRIBUTING.md) & [`SECURITY.md`](SECURITY.md) — Contribution gates and private vulnerability reporting

## License

MIT — see [`LICENSE`](LICENSE).

---

<div align="center">

**PikaKit v4.0.0** · 55 Public (58 Total) Skills · 20 Workflows · 17 Entrypoints · 5 Rules · Frontier Agent Skill Kit

[⭐ Star on GitHub](https://github.com/pikakit/agent-skills) · [Install via npm](https://www.npmjs.com/package/pikakit) · [pikakit.com](https://pikakit.com)

</div>
