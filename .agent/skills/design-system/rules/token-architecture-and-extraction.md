---
title: "Structure 3-Tier Design Tokens and Visual Spec Extraction"
summary: "Organize design tokens across primitive, semantic, and scoped component tiers with full theme parity, and extract reference screenshots systematically into tokens before coding."
kind: reference
impact: high
tags:
  - design-system
  - design-tokens
  - theming
  - extraction
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "MDN: Using CSS Custom Properties (Variables)"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties"
  - title: "web.dev: Learn Design — Theming"
    url: "https://web.dev/learn/design/theming"
---

# Structure 3-Tier Design Tokens and Visual Spec Extraction

## Guidance

### 3-Tier Token Hierarchy

Never hardcode raw hex values, arbitrary pixel spacing, or ad-hoc border radii inside UI components. Separate raw scales from intent:

1. **Primitive tokens (context-free scale)**: Raw color ramps (`--slate-50`..`--slate-950`), spacing (`--space-1: 4px`, `--space-2: 8px`, ...), radii (`--radius-sm`, `--radius-md`), and type sizes.
2. **Semantic tokens (theme-aware intent)**: Map primitives to purpose (`--surface-canvas`, `--surface-elevated`, `--text-primary`, `--text-muted`, `--border-subtle`, `--accent-primary`, `--status-danger`). Swapping light, dark, and high-contrast themes changes **only** semantic mappings.
3. **Component tokens (optional scoped overrides)**: Define only when a specific widget needs independent theming (`--button-primary-bg`, `--input-focus-ring`) pointing back to semantic tokens.

```css
:root {
  /* Tier 1: Primitives */
  --neutral-0: #ffffff;
  --neutral-950: #0f172a;
  --indigo-600: #4f46e5;
  --space-4: 1rem;

  /* Tier 2: Semantic (Light) */
  --color-surface: var(--neutral-0);
  --color-text: var(--neutral-950);
  --color-accent: var(--indigo-600);
}

[data-theme="dark"] {
  --color-surface: #0b1120;
  --color-text: #f1f5f9;
  --color-accent: #818cf8;
}
```

### Reference & Screenshot Extraction Protocol

When reproducing or harmonizing with an existing design screenshot or Figma reference, extract tokens **before** writing component markup:

1. **Inventory visual primitives**: Sample canvas/surface/text/accent/border colors, font families, type sizes/weights/line-heights, base spacing step (`4px`/`8px`), max container width, column count, radii, and elevation shadows.
2. **Normalize onto a system scale**: Collapse near-duplicate grays or `13px`/`15px` outliers into clean primitive + semantic tokens instead of copying arbitrary magic numbers.
3. **Audit missing states**: Screenshots usually show only the default happy path. Explicitly specify `hover`, `focus-visible`, `active`, `disabled`, `loading`, `empty`, and `error` tokens before implementation.
4. **Verify side-by-side**: Compare rendered contrast, spacing rhythm, and dark-mode parity against the extracted spec.
