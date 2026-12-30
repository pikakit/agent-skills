---
title: "Apply Visual Elevation, Glassmorphism, and Surface Restraint"
summary: "Communicate depth with subtle layered shadows in light mode and tonal elevation in dark mode, apply backdrop-filter glass sparingly with contrast guarantees, and avoid low-contrast neomorphism."
kind: reference
impact: standard
tags:
  - design-system
  - surfaces
  - shadows
  - glassmorphism
  - visual-effects
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "MDN: CSS backdrop-filter"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter"
  - title: "MDN: CSS box-shadow"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/box-shadow"
  - title: "web.dev: Learn Design — Micro Layouts"
    url: "https://web.dev/learn/design/micro-layouts"
---

# Apply Visual Elevation, Glassmorphism, and Surface Restraint

## Guidance

Surface treatments exist to clarify elevation and hierarchy — never to obscure content or sacrifice rendering performance.

### Elevation: Layered Shadows (Light) vs Tonal Surfaces (Dark)

- **Light mode**: Combine two subtle layered shadows (tight contact shadow + soft ambient shadow at low alpha `4–10%`) to establish 3–4 elevation levels (flat, card, dropdown, modal). Avoid heavy single-layer muddy gray drop shadows.
- **Dark mode**: Drop shadows lose visibility against dark canvases. Communicate elevation through slightly lighter surface tokens paired with subtle `1px` top/edge hairlines (`rgba(255, 255, 255, 0.08)`).

### Glassmorphism (`backdrop-filter`) Rules

- Use translucent frosted surfaces **sparingly** (sticky headers, floating toolbars, quick overlays) over soft, low-frequency backgrounds — never over dense text or busy photography where contrast fluctuates unpredictably.
- Always pair translucent fills with a crisp subtle border, test text contrast over the worst-case bright/dark region behind it, and provide an opaque fallback (`@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)`).
- Avoid placing `backdrop-filter` on dozens of scrolling list cards simultaneously — blur passes multiply GPU overdraw on mobile and low-power laptops.

### Surface Anti-Patterns & GPU Hygiene

- **Avoid pure neomorphism for primary UI**: Soft embossed shadows on identical-luminance backgrounds fail WCAG 3:1 UI boundary contrast and make interactive states ambiguous.
- **Gradient & border discipline**: Keep gradients subtle (adjacent hues or luminance shifts) and avoid rainbow neon glows behind body copy. When placing text over hero images, apply a directional dark/light gradient scrim behind the text (`linear-gradient(to top, rgba(0,0,0,0.72), transparent)`) so contrast holds across arbitrary photos.
- **Use `will-change` sparingly**: Never put `will-change: transform` globally on `*` or static cards; promote only actively animating elements to avoid exhausting GPU layer memory.
