---
title: Tailwind v4 CSS-First Configuration
summary: 'Configure Tailwind CSS v4 with @import "tailwindcss", CSS-first @theme OKLCH tokens, namespace resets (--color-*: initial), @theme inline for runtime CSS variables, and @custom-variant dark.'
kind: reference
impact: standard
tags: [tailwind-kit, tailwind-v4, theme, dark-mode]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Tailwind CSS Theme Variables
    url: https://tailwindcss.com/docs/theme
  - title: Tailwind CSS Dark Mode
    url: https://tailwindcss.com/docs/dark-mode
  - title: Tailwind CSS Functions and Directives
    url: https://tailwindcss.com/docs/functions-and-directives
---

# Tailwind v4 CSS-First Configuration

## Guidance

### 1. Entry Point and Class-Based Dark Mode

In Tailwind CSS v4, replace `@tailwind` directives and `tailwind.config.js` with CSS-first directives:

```css
@import "tailwindcss";

/* Opt into class/attribute-driven dark mode instead of prefers-color-scheme only */
@custom-variant dark (&:where(.dark, .dark *));
```

### 2. Defining Tokens with `@theme` (Extending vs. Resetting Namespaces)

Variables inside `@theme` automatically generate matching utility classes (`bg-brand`, `text-brand`, `font-display`, `rounded-card`).

```css
/* Extend defaults while adding project tokens */
@theme {
  --color-brand: oklch(0.62 0.18 255);
  --color-brand-hover: oklch(0.56 0.2 255);
  --font-sans: "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", monospace;
  --radius-card: 0.75rem;
}

/* Override/lock a full namespace by resetting it first with `initial` */
@theme {
  --color-*: initial;
  --color-white: #ffffff;
  --color-black: #000000;
  --color-canvas: oklch(0.98 0 0);
  --color-ink: oklch(0.18 0 0);
  --color-accent: oklch(0.62 0.18 255);
}
```

### 3. Bridging Runtime CSS Variables with `@theme inline`

When theme values switch dynamically at runtime (e.g., light/dark mode tokens defined on `:root` and `.dark` or tenant themes), use `@theme inline` so generated utilities reference `var(--surface)` directly instead of baking a static fallback at build time:

```css
:root {
  --surface: oklch(0.99 0 0);
  --surface-muted: oklch(0.95 0 0);
  --foreground: oklch(0.18 0 0);
}

.dark {
  --surface: oklch(0.15 0 0);
  --surface-muted: oklch(0.22 0 0);
  --foreground: oklch(0.96 0 0);
}

@theme inline {
  --color-surface: var(--surface);
  --color-surface-muted: var(--surface-muted);
  --color-foreground: var(--foreground);
}
```

### 4. Extending vs. Overriding Decision Matrix

| Pattern | Directive | Use When |
|---|---|---|
| **Extend** | `@theme { --color-brand: ...; }` | Adding brand tokens while keeping Tailwind's built-in palette |
| **Strict Override** | `@theme { --color-*: initial; ... }` | Enforcing a closed design-system palette with zero stray default colors |
| **Runtime Variable Bridge** | `@theme inline { --color-surface: var(--surface); }` | Values change dynamically via `.dark`, `[data-theme]`, or user themes |
| **Custom Dark Variant** | `@custom-variant dark (&:where(.dark, .dark *));` | Manual theme toggle overriding OS `prefers-color-scheme` |

### 5. OKLCH Color Scale Reference

`oklch(L C H)` provides perceptually uniform lightness (`L`: `0` black to `1` white), chroma (`C`: `0` gray to `~0.4` vivid), and hue (`H`: `0`–`360` degrees), making accessible light/dark step generation predictable.
