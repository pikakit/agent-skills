<div align="center">

<h1>
  <img src="./assets/logo.png" width="48" align="center" alt="PikaKit Logo" style="vertical-align: middle; margin-right: 10px;" />
  PIKA<span style="color: #c0ff00;">KIT</span>
</h1>

### The AI Operating System for Production-Grade Development

Build production-grade features with enforced architecture, validated workflows, and reusable engineering knowledge.

PikaKit transforms any AI into a Senior Engineer — not by prompting harder, but by controlling how it executes, learns, and improves over time.

[![npm](https://img.shields.io/badge/npm-v3.9.224-7c3aed?style=for-the-badge&logo=npm&logoColor=white&labelColor=18181b)](https://www.npmjs.com/package/pikakit)
[![Skills](https://img.shields.io/badge/52_skills-06b6d4?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![Workflows](https://img.shields.io/badge/19_workflows-10b981?style=for-the-badge&labelColor=18181b)](https://github.com/pikakit/agent-skills)
[![TypeScript](https://img.shields.io/badge/typescript_cli_·_engine-3178c6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=18181b)](https://github.com/pikakit/agent-skills)

```bash
npx pikakit
```

Used with Cursor · Windsurf · Roo Code · Cline · Antigravity

</div>

---

## ⚡ AI Coding is Broken

Today’s AI tools can write code — but they:
- Break your architecture
- Forget past mistakes
- Require constant supervision
- Produce inconsistent results

## PikaKit Fixes This

PikaKit turns AI into a deterministic engineering system:
- Enforces architecture & best practices
- Learns from every failure
- Executes workflows autonomously
- Ships production-ready code

---

## ⚡ What Makes PikaKit Different?

**Without PikaKit:**
- AI = autocomplete
- You = babysitter
- Bugs = repeated forever

**With PikaKit:**
- AI follows enforced engineering rules
- Verified lessons can be promoted into reviewed knowledge
- Stable knowledge can become reusable Skills after explicit review
- Workflows expose deterministic routing and validation contracts
- **Dynamic Skill Detection** resolves declared capabilities from observed context

---

## 🏗️ System Overview

```text
You → AI → PikaKit → Production Code
             ↑
      Learns from mistakes
```

### Production-Grade Pipeline

“Production-grade” describes the engineering rubric in [`.agent/standards/PRODUCTION_RUBRIC.md`](.agent/standards/PRODUCTION_RUBRIC.md); it does not claim affiliation with any company.

```text
/think → /plan → /build → /validate → /launch → /monitor
  ↑                                                  |
  └──────────────── feedback loop ───────────────────┘
```

### Deep Architecture

<div align="center">
<img src="./assets/architecture.png" width="600" alt="PikaKit Architecture - IDE Engine → Knowledge Engine → Runtime" />
</div>

---

## 🧱 The 5 Pillars

### 1️⃣ Versioned Skills
**52 public skills and 13 nested sub-skills** provide routed engineering knowledge. A skill claims executable capability only when a script and test implement it.

*Top Skills include:*
- ⚛️ **`react-pro`**: Next.js App Router & React expert.
- 🐞 **`debug-pro`**: Systematic root-cause analysis & defense-in-depth verification.
- 📐 **`system-design`**: Architectural decision framework & ADR documentation.

### 2️⃣ Autonomous Workflows
Run complex tasks with a single command:
- `/autopilot` — route → plan → execute → integrate → verify
- `/think` — structured decision-making
- `/diagnose` — hypothesis-driven debugging

> All 19 workflows use schema-validated required and conditional skill routes. `workflow:resolve` selects only capabilities supported by installed skill descriptors and exposes executable entrypoints explicitly.

### 3️⃣ Self-Learning Knowledge Engine
Only verified, reusable lessons become durable knowledge:
- **Evidence** → immutable, redacted records and scoped signals
- **Accepted lessons** → schema-validated concepts, gotchas, playbooks, invariants, or decisions
- **Generated indexes** → deterministic BM25 catalog, graph, and lexical index
- **IDE context** → local JSON query and byte-bounded context packs

Markdown under `.agent/knowledge/` remains authoritative. Capture and promotion are dry-run by default; writes require `--apply`. Proposed, stale, future-dated, superseded, or inapplicable knowledge is excluded from default retrieval.

```bash
# Inspect corpus state and generated-index drift
npm run knowledge -- status --format json

# Capture a reviewed event, then rebuild deterministic artifacts
npm run knowledge -- capture --input event.json --apply --format json
npm run knowledge -- compile --apply --format json

# Validate the corpus and generated artifacts
npm run validate:knowledge -- --format json
npm run validate:knowledge:generated
```

For Antigravity and other IDEs, pass a local payload conforming to `.agent/standards/ide-context.schema.json`:

```json
{
  "schema_version": "1.0.0",
  "workspace": "agent-skill-kit",
  "task": "diagnose a TypeScript import error",
  "active_file": "src/example.ts",
  "language": "typescript",
  "diagnostics": [{ "severity": "error", "code": "TS2307", "message": "Cannot find module" }],
  "platform": "windows",
  "ide": "antigravity",
  "budget_bytes": 4096
}
```

```bash
npm run knowledge:retrieve -- query .agent/knowledge --input ide-context.json
npm run knowledge:retrieve -- context .agent/knowledge --input ide-context.json --budget 4096
```

The protocol is local and read-only. PikaKit does not claim an Antigravity extension, silently ingest chat or Git history, or approve IDE permissions.

### 4️⃣ Modular Rules Architecture
5 focused rule files define governance without duplicating workflow or skill contracts:

| File | Purpose |
|------|---------|
| `GEMINI.md` | Authority, safety, and irreversible-action boundaries |
| `autopilot.md` | Multi-workstream execution aligned with `/autopilot` |
| `code-rules.md` | Mutation, verification, and completion invariants |
| `dynamic-skill-detection.md` | Capability-based workflow routing and failure contract |
| `auto-knowledge-ingest.md` | Evidence-backed knowledge capture contract |

> Workflow phases live in the typed workflow catalog, skill capabilities live in `SKILL.md`, and project facts live in the evidence-backed knowledge base.

Each rule-based skill exposes a compact generated `AGENTS.md` manifest. Full deterministic content is versioned in `references/AGENTS.full.md`; `npm run validate` rejects stale artifacts, invalid schemas, stale reviews, unapproved sources, and routing regressions.

### 5️⃣ IDE Execution Layer
A validated local contract connects editor context to PikaKit:
- IDE diagnostics and active-file context use a versioned JSON schema
- Retrieval is local, deterministic, and budget-bounded
- Mutating actions remain subject to the editor and user permission model

---

## 🛡️ Built for Safe Autonomy

PikaKit operates under strict safeguards:

- **Human approval** for critical operations
- **Dry-run by default** for knowledge capture and promotion
- **Byte-exact transactional rollback** for writes owned by the knowledge compiler
- **No inferred authority** for destructive actions or IDE permission prompts

*Autonomy without control is dangerous. PikaKit gives you both.*

---

## ⚡ Get Started in Seconds

### Prerequisites
- **Node.js:** v18 or newer.
- **AI Editor:** Cursor, Windsurf, Roo Code, Cline, or Antigravity.
- **LLM Context:** Claude 3.5 Sonnet or Gemini 3.1 Pro via API (recommended for best autonomy).

### Quick Start

```bash
npx pikakit
```

Then in your AI editor:
> Run `/autopilot` to rebuild auth using Next.js App Router

### Updating PikaKit

To update to the latest version while safely preserving your personal data (knowledge base, memory, concepts):

```bash
npx pikakit update
```

*(Tip: Add `--force` to skip interactive prompts: `npx pikakit update --force`)*



## 🧠 Not a Prompt Library. Not a Wrapper.

PikaKit is an **AI Operating System**.

It sits between your AI and your codebase — controlling execution, enforcing rules, and continuously improving outcomes.

Like how Docker standardized environments, **PikaKit standardizes AI behavior in production.**

---

## 🔥 Built for Serious Developers

Designed for teams who want:
- Production-grade AI outputs
- Deterministic behavior
- Long-term learning systems

*Not just demos. Not just prototypes.*

---

## 🤝 Contributing

We welcome contributions to PikaKit! Whether it's adding a new Skill, improving documentation, or fixing a bug, please feel free to open a Pull Request or Issue on GitHub. 

## ⚖️ License

PikaKit is open-source software licensed under the [MIT License](./LICENSE).
---

## 🚀 Stop Prompting. Start Building.

Turn your AI into a real engineer.

```bash
npx pikakit
```

<div align="center">

**PikaKit v3.9.224** · 52 Skills · 19 Workflows · 5 Rules · Schema-Validated Routing

[⭐ Star on GitHub](https://github.com/pikakit/agent-skills) · [Install via npm](https://www.npmjs.com/package/pikakit) · [pikakit.com](https://pikakit.com)

</div>
