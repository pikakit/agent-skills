---
name: tailwind-kit
description: "Tailwind CSS implementation guidance for responsive layouts, tokens, variants, and version 4 configuration. Use for Tailwind utility code. Do not use for framework architecture or product design decisions."
metadata:
  id: tailwind-kit
  schema_version: "2.0.0"
  type: knowledge
  category: frontend
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["Tailwind CSS","utility classes","responsive Tailwind","Tailwind v4"]
  negative_triggers: ["React state architecture","product design research","native mobile styles"]
  coordinates_with: [design-system, react-pro, nextjs-pro]
  capabilities: ["compose maintainable utilities","configure Tailwind v4","review responsive styling"]
  platforms: [web]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Tailwind Kit

Write deterministic, token-backed Tailwind CSS matching the repository's exact major version, mobile-first layout discipline, and static class scanning rules.

## Mandatory Step 1: Detect Version (`v3` vs `v4`)

**Before writing a single class or CSS directive**, inspect `package.json` (`tailwindcss`) and the CSS entry file:

| Feature | Tailwind v4 (`^4.x`) | Tailwind v3 (`^3.x`) |
|---|---|---|
| **CSS Entry** | `@import "tailwindcss";` | `@tailwind base; @tailwind components; @tailwind utilities;` |
| **Theme Tokens** | CSS-first `@theme { --color-*: oklch(...); }` | `tailwind.config.{js,ts}` (`theme.extend`) |
| **Gradients** | `bg-linear-to-r` | `bg-gradient-to-r` |
| **Opacity Scale** | Any integer works natively (`/8`, `/62`) | **Trap**: Multiples of 5 only (`0`–`100`); `/8` or `/62` **silently drop** unless bracketed (`bg-black/[0.08]`) or extended! |
| **Containers** | Native (`@container`, `@md:`) | Requires `@tailwindcss/container-queries` |
| **Dark Mode** | `@custom-variant dark (...)` or `prefers-color-scheme` | `darkMode: 'class'` / `'selector'` |

Never mix v4 directives (`@theme`, `@import "tailwindcss"`, `bg-linear-*`) into v3, or emit unbracketed non-multiple-of-5 opacity modifiers on v3.

## Core Discipline

1. **Mobile-First & Container-Aware**: Base classes target mobile; layer upward (`sm:` → `md:` → `lg:` → `xl:`) for page layout and use `@container`/`@md:` for reusable widgets.
2. **Static Class Discoverability**: Tailwind scans full literal strings at build time — never interpolate classes (`` `bg-${tone}-500` ``); map variants with explicit lookup objects.
3. **Component Extraction**: Extract a component once a utility group repeats 3+ times or carries variants. Merge overrides via `cn()` (`clsx` + `tailwind-merge`), type variants with `cva`, and limit `@apply` to static prose.
4. **Token & Dark Parity**: Consume semantic theme tokens and maintain paired light/`dark:` (or CSS variable) contrast across states and `:focus-visible` rings.

## Workflow

1. Detect Tailwind version, build plugin, dark-mode mode, and existing design tokens.
2. Choose viewport vs `@container` layout rules and map semantic tokens.
3. Implement utilities via static literals + `cn()`/`cva`, then run the CSS build and confirm custom tokens/opacities compile into output CSS.

## LLM Red Flags

- Emitting v4 `@theme` or `bg-linear-to-r` in a v3 repo, or hacking `tailwind.config.js` in a v4 repo.
- Writing `bg-white/8` or `border-zinc-500/12` in v3 where non-multiple-of-5 opacities silently generate no CSS.
- Building dynamic class strings via template interpolation that get purged in production builds.
- Recreating BEM stylesheets with heavy `@apply`, or concatenating `className` without `tailwind-merge`.

## Resource Map (3 Rules)

Load only the rule matching the active task; compact manifest in [AGENTS.md](AGENTS.md).

| File | Focus |
|---|---|
| [v4-config.md](rules/v4-config.md) | Tailwind v4 `@import`, `@theme`, `--color-*: initial`, `@theme inline`, `@custom-variant dark` |
| [components.md](rules/components.md) | `cn()` merging, `cva` typed variants, class order, `@apply` limits |
| [responsive.md](rules/responsive.md) | Mobile-first breakpoints, `@container` queries, auto-fit grids, `clamp()` |

## Boundaries

- Route color theory, token governance, and WCAG contrast to `design-system`; route React state/hooks to `react-pro`; route Next.js RSC/bundles to `nextjs-pro`.
