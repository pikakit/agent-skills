---
name: design-system
description: Accessible design-system architecture for tokens, typography, color, motion, components, and governance. Not for artwork or React state.
metadata:
  id: design-system
  schema_version: "2.0.0"
  type: hybrid
  category: design
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [design system, design tokens, color system, typography scale, component library]
  negative_triggers: [one-off illustration, React state logic, mobile build configuration]
  coordinates_with: [react-pro, tailwind-kit, mobile-design, studio]
  capabilities: [define accessible tokens, specify component governance, review motion and visual hierarchy]
  entrypoints:
    ux-audit: {script: .agent/skills/design-system/scripts/ux_audit.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [web, android, ios]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Design System

Architect accessible visual languages anchored in 3-tier tokens, perceptually uniform OKLCH palettes, verified WCAG 2.2 contrast and focus rings, modular typography, and compositor-only motion.

## Core Architecture

- **3-Tier Tokens**: **Primitive** raw scales (`--neutral-950`, `--space-4`) → **Semantic** theme aliases (`--color-surface`, `--color-text`, `--color-accent`) for light/dark/high-contrast → **Component** overrides (`--btn-bg`) only when scoped theming is needed. Components never hardcode raw hex/px.
- **WCAG 2.2 Contrast & Focus**: ≥ 4.5:1 normal text (AAA 7:1), ≥ 3:1 large text (≥ 18pt / 14pt bold), controls, and `:focus-visible` outlines (≥ 2px offset); never signal state by color alone; use native semantic HTML before ARIA.
- **Color, Type, Space & Motion**: 60-30-10 proportion with 1 sharp accent in OKLCH; modular scale, 45–75ch measure, zoom-safe fluid `clamp(rem, rem + vw, rem)`, 4px/8px grid + `@container` queries; restrained `transform`/`opacity` motion (150–300ms) with mandatory `prefers-reduced-motion` fallbacks.

## Workflow

1. Confirm product domain, platforms (`web`/`ios`/`android`), theme modes, and existing tokens or screenshots.
2. Extract reference specs via [token-architecture-and-extraction](rules/token-architecture-and-extraction.md) or select domain density via [domain-design-patterns](rules/domain-design-patterns.md).
3. Define 3-tier tokens with light/dark parity and full component states (default, hover, focus-visible, active, disabled, loading, empty, error).
4. Run the `ux-audit` CLI below and verify rendered contrast, keyboard focus order, 200% zoom, and reduced-motion on live builds.

## CLI

```bash
# Direct / consumer repo execution
node --import tsx .agent/skills/design-system/scripts/ux_audit.ts [targetDir] [--root <dir>] [--format text|json]

# Integrated kit checklist / verification suite
npm run checklist -- [project]
npm run verify -- [project] --url <url>
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints warnings in text mode), `1` audit errors found, `2` invalid flags or runtime error.

## LLM Red Flags

- Hardcoding hex/px in components instead of semantic tokens, or shipping 5 equally weighted colors / generic purple-blue slop.
- Writing `outline: none` without `:focus-visible`, using `<div onClick>`, or shipping icon-only `<button>` controls without `aria-label`.
- Animating layout properties (`width`, `height`, `top`, `margin`) or ignoring `prefers-reduced-motion`.
- Claiming WCAG compliance from token intent or static `ux-audit` alone without measured rendered contrast ratios.

## Resource Map (10 Rules + Script)

Load only the active concern; compiled summary in [AGENTS.md](AGENTS.md).

| Category (Count) | Rules & Tool |
|---|---|
| **Tokens & Color (2)** | [token-architecture-and-extraction](rules/token-architecture-and-extraction.md), [color-systems-and-contrast](rules/color-systems-and-contrast.md) |
| **Typography & Layout (2)** | [typography-scale-and-rhythm](rules/typography-scale-and-rhythm.md), [spatial-composition-and-layout](rules/spatial-composition-and-layout.md) |
| **Motion & Surfaces (2)** | [motion-and-reduced-motion](rules/motion-and-reduced-motion.md), [visual-effects-and-surfaces](rules/visual-effects-and-surfaces.md) |
| **UX, Forms & Domains (3)** | [ux-laws-and-cognitive-load](rules/ux-laws-and-cognitive-load.md), [trust-forms-and-states](rules/trust-forms-and-states.md), [domain-design-patterns](rules/domain-design-patterns.md) |
| **A11y & Tool (1 + CLI)** | [accessibility-and-focus-rings](rules/accessibility-and-focus-rings.md), [ux_audit.ts](scripts/ux_audit.ts) |

## Boundaries

- Route Tailwind utilities to `tailwind-kit`, React state logic to `react-pro`, mobile touch/HIG/Material to `mobile-design`, dataset lookup to `studio`, and image prompts to `ai-artist`. Static `ux-audit` checks templates/CSS only.
