# Tailwind Kit Agent Rules

> Generated from 3 source rules for tailwind-kit v4.0.0. Do not edit directly.

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Component Extraction and Typed Variants](rules/components.md) | Extract repeated Tailwind utility groups into components using cn() (clsx + tailwind-merge) and cva typed variants, keep classes static for scanning, and reserve @apply for static prose. |
| standard | reference | [Responsive Layouts and Container Queries](rules/responsive.md) | Layer mobile-first viewport breakpoints for page shells, use native @container queries for reusable widgets, prefer auto-fit CSS grids and fluid clamp() sizing, and preserve media aspect ratios. |
| standard | reference | [Tailwind v4 CSS-First Configuration](rules/v4-config.md) | Configure Tailwind CSS v4 with @import "tailwindcss", CSS-first @theme OKLCH tokens, namespace resets (--color-*: initial), @theme inline for runtime CSS variables, and @custom-variant dark. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
