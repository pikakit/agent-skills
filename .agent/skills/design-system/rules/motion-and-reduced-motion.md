---
title: "Design Compositor-Only Motion and Reduced-Motion Fallbacks"
summary: "Use restrained, purpose-driven animations (150-300ms) restricted to GPU-composited transform and opacity, native CSS scroll-timeline where suitable, and mandatory prefers-reduced-motion fallbacks."
kind: reference
impact: high
tags:
  - design-system
  - motion
  - animation
  - reduced-motion
  - performance
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "web.dev: How to Create High-Performance CSS Animations"
    url: "https://web.dev/articles/animations-guide"
  - title: "MDN: prefers-reduced-motion Media Feature"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion"
  - title: "web.dev: Prefers-Reduced-Motion Accessibility"
    url: "https://web.dev/articles/prefers-reduced-motion"
  - title: "MDN: CSS scroll-timeline"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-timeline"
---

# Design Compositor-Only Motion and Reduced-Motion Fallbacks

## Guidance

One coherent, purposeful transition communicating spatial state beats dozens of scattered micro-animations competing for attention.

### Duration & Easing Tokens

| Purpose | Duration | Easing |
|---|---|---|
| Micro-feedback (button press, toggle, checkbox) | `100–150ms` | `cubic-bezier(0.2, 0, 0, 1)` |
| UI state change (dropdown, modal, drawer, tab indicator) | `180–280ms` | `ease-out` on enter, faster `ease-in` (`~70%` duration) on exit |
| Orchestrated page/hero reveal | `300–450ms` (stagger `30–60ms`, cap total `< 700ms`) | Decelerated `ease-out` or critically damped spring |

- Never delay frequent user tasks (closing modals, typing, filtering) behind slow `> 400ms` transitions.

### GPU-Composited Properties Only

- Animate **only** `transform`, `opacity`, and sparingly `clip-path` / `filter`.
- **Never animate layout-triggering properties** (`width`, `height`, `top`, `left`, `margin`, `padding`, `border-width`) — they trigger main-thread layout/paint thrashing on every frame.
- Use native CSS scroll-driven animations (`animation-timeline: scroll()` / `view()`) for scroll-linked reveals/progress bars instead of main-thread `scroll` event listeners; provide sensible static fallback styling where unsupported.
- Keep Lottie/SVG/particle embellishments lightweight (`< 50 KB`, paused when off-screen or tab hidden) and never attach heavy particle canvases behind text-heavy UI.

### Mandatory `prefers-reduced-motion` Support

Motion can trigger vestibular discomfort and nausea. Always replace spatial travel (slides, zooms, parallax, bounces) with subtle opacity cross-fades or instant state switches when reduced motion is requested:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- Where an animation conveys essential progress (loading spinner), slow or replace it with a calm pulsing opacity or static progress bar rather than removing feedback completely.
