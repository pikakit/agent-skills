<p align="center">
  <img src="./assets/logo.png" width="76" alt="PikaKit Logo" />
</p>

<h1 align="center">PIKAKIT</h1>

<p align="center">
  <strong>Make your AI coding assistant ship like a senior engineer.</strong><br />
  Proven skills, guided workflows, real automated checks, and lasting project memory — installed in one command.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/pikakit"><img src="https://img.shields.io/badge/npm-v4.0.2-7c3aed?style=for-the-badge&logo=npm&logoColor=white&labelColor=18181b" alt="npm version" /></a>
  <a href="https://github.com/pikakit/agent-skills"><img src="https://img.shields.io/badge/55_skills-06b6d4?style=for-the-badge&labelColor=18181b" alt="55 skills" /></a>
  <a href="https://github.com/pikakit/agent-skills"><img src="https://img.shields.io/badge/20_workflows-10b981?style=for-the-badge&labelColor=18181b" alt="20 workflows" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/MIT_License-3178c6?style=for-the-badge&labelColor=18181b" alt="MIT License" /></a>
</p>

```bash
npx pikakit
```

<p align="center">
  <sub>Free & open source · Works with any AI coding tool · Zero extra packages in your project</sub>
</p>

---

## Why Developers Switch to PikaKit

Most AI setups rely on long prompts and wishful thinking. **PikaKit** turns your AI assistant into a disciplined, repeatable engineering system.

| Without PikaKit | With PikaKit |
|---|---|
| AI forgets your project conventions every new session | **Remembers verified fixes & team decisions** across sessions |
| Says *"done"* without proving the code actually works | **Runs real checks automatically** before wrapping up |
| Bloats context windows with giant instruction files | **Stays razor-light (`12.3 KB` core — 59% leaner)** so AI focuses on your code |
| Clunky plugins, popups, and fragile upgrades | **Pure CLI toolkit** — clean installs, safe updates, zero bloat |

---

## Everything You Get in 10 Seconds

- **55 Ready-to-Use Skills** — Battle-tested playbooks for web, backend, mobile, cloud, security, testing, and UI design. Only the relevant skills load for your task, keeping responses fast and sharp.
- **20 Guided Workflows** — Go from rough idea to production release with clear slash commands (`/plan`, `/build`, `/fix`, `/inspect`, `/validate`, `/launch`), while quick edits stay fast with zero ceremony.
- **Real Proof, Not Guesswork** — Standalone checks catch bugs, broken links, and leaked secrets right on your machine — up to **3.5× faster**, with zero extra dependencies across JavaScript, TypeScript, Python, Go, Rust, and Flutter projects.
- **Project Memory That Never Gets Wiped** — Records real lessons and architecture decisions in `.agent/knowledge/` so your AI stops making the same mistake twice — preserved **100% untouched** on every upgrade.

---

## What's New in PikaKit v4.0.2

- **Zero Extension Bloat:** Removed the legacy IDE extension and extra install prompts — PikaKit is now a clean, standalone CLI and runtime toolkit.
- **45% Lighter Installer:** Trimmed the CLI package from `91.8 kB` down to **`50.8 kB`** for faster setup.
- **Faster Out of the Box:** Prebuilt standalone tools run directly on Node.js (`>= 20.6.0`) with zero dependencies to install in your repo.

---

## Start in 1 Command

```bash
# Interactive setup (auto-detects your AI coding setup)
npx pikakit

# Automated install for scripts & CI
npx pikakit add pikakit/agent-skills --yes --format json

# Optional: start PikaKit's local tool server
npx pikakit mcp
```

### Everyday Commands After Install

| Command | When to use it |
|---|---|
| `/think` | Compare architecture options before writing code |
| `/plan` | Break a feature into a clear, step-by-step blueprint |
| `/build` | Build a full feature end to end with automatic checks |
| `/cook` | Ship a small, focused edit fast |
| `/fix` | Trace root causes and verify the bug stays fixed |
| `/validate` | Run full quality, test, and security verification |
| `/launch` | Ship safely with pre-release checks and a rollback plan |
| `/knowledge` | Save, search, and maintain your project's long-term memory |

---

## Built for Trust

- **100% routing accuracy** across real-world English & Vietnamese engineering prompts
- **17 automated quality gates** and **177 automated tests** verified on Windows, Linux, and macOS
- **Non-destructive by design** — never overwrites your existing project instructions or `.agent/knowledge/`

---

## Explore & Contribute

- **Companion CLI:** [pikakit/add-skill-kit](https://github.com/pikakit/add-skill-kit) · [npm package](https://www.npmjs.com/package/pikakit)
- **Technical Reference:** [`docs/README.md`](docs/README.md) · [`AGENTS.md`](AGENTS.md) · [`llms.txt`](llms.txt)
- **Local Maintainer Check:** `git clone https://github.com/pikakit/agent-skills.git && npm ci && npm run validate`
- **Community & Safety:** [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`LICENSE`](LICENSE) (MIT)

---

<div align="center">

**PikaKit v4.0.2** · 55 Public (58 Total) Skills · 20 Workflows · 17 Entrypoints · 5 Rules

[Star on GitHub](https://github.com/pikakit/agent-skills) · [Install via npm](https://www.npmjs.com/package/pikakit) · [pikakit.com](https://pikakit.com)

</div>
