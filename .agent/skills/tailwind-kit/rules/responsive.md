---
title: Responsive Layouts and Container Queries
summary: Layer mobile-first viewport breakpoints for page shells, use native @container queries for reusable widgets, prefer auto-fit CSS grids and fluid clamp() sizing, and preserve media aspect ratios.
kind: reference
impact: standard
tags: [tailwind-kit, responsive, container-queries]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Tailwind CSS Responsive Design
    url: https://tailwindcss.com/docs/responsive-design
---

# Responsive Layouts and Container Queries

## Guidance

### 1. Mobile-First Viewport Breakpoints (Page Shells)

Write unprefixed classes for mobile (`0px`), then override upward (`sm:` 640px → `md:` 768px → `lg:` 1024px → `xl:` 1280px → `2xl:` 1536px):

```html
<div class="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
  <aside class="hidden lg:block">Sidebar</aside>
  <main class="min-w-0">Content</main>
</div>
```

### 2. Container Queries (Reusable Components)

Use `@container` (built into Tailwind v4; via `@tailwindcss/container-queries` on v3) when a card, widget, or dashboard panel must adapt to its parent width rather than the browser viewport:

```html
<div class="@container">
  <article class="flex flex-col @sm:flex-row @md:grid @md:grid-cols-3 gap-4">
    <div>Metric A</div>
    <div>Metric B</div>
    <div>Metric C</div>
  </article>
</div>

<!-- Named container for nested layouts -->
<div class="@container/sidebar">
  <nav class="flex flex-col @sm/sidebar:flex-row gap-2">...</nav>
</div>
```

| Layout Level | Modifier Type |
|---|---|
| Page shell (header, sidebar, outer columns) | Viewport (`md:`, `lg:`) |
| Reusable card, chart widget, sidebar panel | Container (`@sm:`, `@md:`, `@lg:`) |

### 3. Fluid Grids, Typography, and Media Stability

- **Breakpoint-free auto-fit grid**: `grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6`
- **Fluid heading scale**: `text-[clamp(1.5rem,4vw,3rem)] font-bold tracking-tight`
- **Zero-CLS media**: Always constrain media containers with explicit `aspect-video` / `aspect-square` and `object-cover` (`<div class="aspect-video overflow-hidden rounded-lg"><img class="h-full w-full object-cover" ... /></div>`).
- Always add `min-w-0` on flex/grid children containing long text, code blocks, or tables so they shrink instead of causing horizontal overflow.

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Desktop-first overrides (`max-md:`) everywhere | Mobile-first base classes, layer upward |
| Viewport breakpoints inside portable widgets | `@container` and `@md:` container modifiers |
| Fixed pixel widths on fluid layouts | `w-full max-w-7xl` and auto-fit grids |
| Unsized images causing layout shift (CLS) | Explicit `aspect-*` wrappers + responsive `sizes` |
