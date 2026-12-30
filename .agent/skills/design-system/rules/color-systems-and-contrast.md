---
title: "Build Accessible Color Systems, OKLCH Palettes, and Dark Mode"
summary: "Build perceptually uniform OKLCH palettes using dominant/neutral/accent proportions, enforce WCAG 2.2 contrast ratios, adapt dark-mode surfaces and saturation, and avoid color-only state cues."
kind: reference
impact: critical
tags:
  - design-system
  - color
  - oklch
  - dark-mode
  - contrast
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "MDN: CSS oklch() Color Function"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch"
  - title: "web.dev: Color and Contrast Accessibility"
    url: "https://web.dev/articles/color-and-contrast-accessibility"
  - title: "W3C WCAG 2.2: Contrast (Minimum)"
    url: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"
---

# Build Accessible Color Systems, OKLCH Palettes, and Dark Mode

## Guidance

### Intentional Proportion & Perceptual Scales

- **Commit to hierarchy (60-30-10)**: Allocate ~60–70% to calm canvas/neutral surfaces, ~20–30% to secondary structure and typography, and ~10% to a single sharp brand accent. Avoid distributing five saturated colors equally or defaulting to generic purple-blue AI gradients.
- **Generate ramps in `oklch()`**: Unlike HSL (where 50% yellow looks far brighter than 50% blue), OKLCH lightness (`L`) is perceptually uniform across hues — making predictable WCAG contrast steps trivial across light, dark, and semantic status scales.
- **Tinted neutrals**: Infuse neutral grays with a tiny chroma (`C ≈ 0.005–0.015`) aligned with the primary hue so surfaces feel cohesive instead of sterile pure `#808080`.

### Mandatory WCAG 2.2 Contrast Floors

| Element | Minimum AA | Enhanced AAA |
|---|---|---|
| Normal body text (`< 18pt` / `< 14pt` bold) | **4.5 : 1** | **7.0 : 1** |
| Large text (`>= 18pt` / `>= 14pt` bold) | **3.0 : 1** | **4.5 : 1** |
| UI controls, input borders, icons & focus rings | **3.0 : 1** | — |

- Never claim WCAG compliance from token intent alone — measure actual **rendered** foreground/background pairs across hover, active, selected, and dark-mode combinations (note that disabled controls are exempt from AA floors, but placeholder text that carries instructions must still meet 4.5:1).
- **Never convey state by color alone**: Always combine red/amber/green indicators with distinct icons, patterns, or explicit text labels for color-vision deficiency (~8% of males).

### Dark Mode Color Adaptation

- Never blindly invert hex colors. Replace pure `#000000`/`#FFFFFF` extremes with deep layered surfaces (`oklch(0.16 ...)` canvas → `oklch(0.20 ...)` card → `oklch(0.25 ...)` popover) and crisp off-white primary text (`oklch(0.95 ...)`).
- Lower chroma and raise lightness slightly on primary/status accents in dark mode so saturated reds and blues do not vibrate optically while maintaining ≥ 4.5:1 contrast.
