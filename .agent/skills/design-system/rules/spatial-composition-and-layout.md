---
title: "Architect Spatial Composition, Spacing Grids, and Container Queries"
summary: "Anchor layouts to a 4px/8px spacing rhythm, combine CSS Grid macro-structures with @container queries for portable components, and balance intentional visual hierarchy with whitespace."
kind: reference
impact: standard
tags:
  - design-system
  - layout
  - spacing
  - css-grid
  - container-queries
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "MDN: CSS Grid Layout"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout"
  - title: "MDN: CSS Container Queries"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries"
  - title: "web.dev: Learn Design — Macro Layouts"
    url: "https://web.dev/learn/design/macro-layouts"
---

# Architect Spatial Composition, Spacing Grids, and Container Queries

## Guidance

### Spacing Scale & Law of Proximity

- Anchor spacing tokens to a **`4px` micro / `8px` macro** scale (`4, 8, 12, 16, 24, 32, 48, 64, 96px`).
- **Proximity encodes hierarchy**: Spacing *inside* a component (label to input: `4–8px`) must always be smaller than spacing *between* sibling controls (`12–16px`), which must be smaller than spacing *between* sections (`48–96px`).
- Use whitespace deliberately: generous breathing room for editorial/marketing pages, controlled compact density (`12–16px` card padding) for data-heavy operational tools.

### Macro CSS Grid + Component `@container` Queries

- **Macro page layout (`display: grid`)**: Define page shells, sidebars, sticky panels, and responsive multi-column grids (`grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr))`) so layouts adapt fluidly without brittle pixel breakpoints.
- **Portable components (`container-type: inline-size`)**: Drive card, stat-tile, and widget layout changes via `@container` queries instead of viewport `@media` queries — the same `<MetricCard>` renders cleanly in both a narrow `280px` sidebar and a `900px` main canvas.

```css
.card-slot {
  container-type: inline-size;
}

.card {
  display: grid;
  gap: var(--space-4);
}

@container (min-width: 30rem) {
  .card {
    grid-template-columns: 12rem 1fr;
    align-items: center;
  }
}
```

### Intentional Composition Without Breaking Ergonomics

- Break monotonous centered-stack templates purposefully via asymmetric ratios (`2fr 1fr` editorial splits, bento grids with clear focal anchor, sticky summary rail alongside long detail flow).
- Collapse asymmetric or overlapping compositions cleanly to single-column stacks on narrow screens so content never clips, overlaps unreadably, or causes horizontal scroll (`overflow-x`).
