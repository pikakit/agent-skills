---
title: "Establish Modular Typography Scales, Fluid Sizing, and Reading Rhythm"
summary: "Pair <=2 intentional typefaces with a modular scale, zoom-safe fluid clamp() sizing, 45-75ch body measure, role-specific line-height, variable WOFF2 loading, and tabular numerals."
kind: reference
impact: standard
tags:
  - design-system
  - typography
  - fluid-type
  - readability
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "web.dev: Learn Design — Typography"
    url: "https://web.dev/learn/design/typography"
  - title: "MDN: CSS clamp() Function"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/clamp"
  - title: "web.dev: Best Practices for Fonts"
    url: "https://web.dev/articles/font-best-practices"
---

# Establish Modular Typography Scales, Fluid Sizing, and Reading Rhythm

## Guidance

### Modular Scale & Zoom-Safe Fluid `clamp()`

- Choose one modular ratio matching information density: **1.125–1.200** (Minor/Major Second–Third) for dense SaaS dashboards and tools; **1.250–1.333** (Major Third–Perfect Fourth) for marketing and editorial sites.
- Use `clamp(min, preferred, max)` for display/heading fluidity, and **always combine `rem` + `vw` in the middle term** so browser text zoom still scales properly (a pure `vw` middle term breaks WCAG 1.4.4 resize):
  ```css
  :root {
    --text-body: 1rem;
    --text-h2: clamp(1.5rem, 1.15rem + 1.5vw, 2.25rem);
    --text-h1: clamp(2rem, 1.35rem + 2.8vw, 3.5rem);
  }
  ```

### Measure, Line Height, Tracking & Numerals

- **Optimal measure**: Constrain running prose to **`45–75ch`** (`max-width: 65ch`). Lines wider than 80 characters cause eye-tracking fatigue; narrower than 40 characters create ragged rhythm.
- **Line height by role**: Tight for display/headings (`1.10–1.25`), comfortable for body prose (`1.50–1.65`), compact for single-line UI labels/buttons (`1.20–1.30`).
- **Optical tracking**: Tighten letter-spacing slightly (`-0.02em` to `-0.03em`) on large display headings; widen tracking (`+0.04em` to `+0.08em`) on small uppercase kickers/eyebrows.
- **Numeric alignment**: Apply `font-variant-numeric: tabular-nums` to dashboards, tables, prices, and timers so columns align vertically and live counters do not jitter.

### Font Pairing & Loading Performance

- Cap projects at **≤ 2 font families** (e.g., distinctive Display + neutral Sans body, or crisp Sans + Monospace for code/data); pair contrastingly (avoid two near-identical geometric sans fonts).
- Prefer self-hosted **WOFF2** (or one **variable font** file covering weights 400–700), subset to required scripts, set `font-display: swap`, and tune fallback metrics (`size-adjust`, `ascent-override`) to eliminate layout shift (CLS).
