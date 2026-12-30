---
title: "Design Mobile Color, OLED Dark Mode, and Outdoor Contrast"
summary: "Maintain daylight readability with >=4.5:1 text contrast (7:1 outdoors), OLED-conscious elevated dark surfaces, iOS semantic colors, Material You dynamic tokens, and colorblind-safe states."
kind: reference
impact: standard
tags:
  - mobile-ux
  - color
  - dark-mode
  - oled
  - contrast
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Color"
    url: "https://developer.apple.com/design/human-interface-guidelines/color"
  - title: "Apple HIG: Dark Mode"
    url: "https://developer.apple.com/design/human-interface-guidelines/dark-mode"
  - title: "Material Design 3: Color System Overview"
    url: "https://m3.material.io/styles/color/system/overview"
  - title: "W3C WCAG 2.2: Contrast (Minimum)"
    url: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"
---

# Design Mobile Color, OLED Dark Mode, and Outdoor Contrast

## Guidance

Phones are used in bright sunlight, dimly lit bedrooms, and on OLED panels where pixel brightness directly drives battery drain. Mobile color choices affect both legibility and power consumption.

### Outdoor & Sunlight Readability

- Enforce at least **4.5:1 contrast** for normal text and **3:1** for large text and interactive UI boundaries (WCAG AA), aiming for **7:1+** on primary outdoor-critical views (maps, transit, delivery, payments).
- Avoid pale gray labels (`#999` or `#BBB` on white), translucent glass overlays over busy photos, and pastel text on light cards — direct sunlight washes them out completely.
- Always pair semantic state colors (error red, success green, warning amber) with explicit icons or text labels so colorblind users and monochrome screens never lose meaning.

### OLED & Dark Mode Discipline

- **Surface elevation via lightness, not shadows**: In dark mode, drop shadows disappear. Distinguish cards, sheets, and dialogs using elevated dark neutrals (`#000000` or `#121212` base → `#1C1C1E` / `#1E1E1E` card → `#2C2C2E` modal) rather than heavy black shadows.
- **Desaturate saturated accents**: Pure saturated reds/blues (`#FF0000`, `#0000FF`) vibrate optically against dark surfaces (halation). Shift accents slightly lighter and less saturated in dark themes while keeping ≥ 4.5:1 contrast against their container.
- **Soften pure white text on OLED**: Use high-contrast off-white (`#F2F2F7` / `rgba(255,255,255,0.87)` primary, `~0.68` secondary) over `#000000`/`#121212` to reduce eye strain and OLED smearing during fast scrolling.

### Platform Semantic Systems

- **iOS**: Use semantic system colors (`label`, `secondaryLabel`, `systemBackground`, `secondarySystemBackground`, `tintColor`) so Light, Dark, Elevated, and Increase Contrast modes adapt automatically.
- **Android (Material You / Dynamic Color)**: Support wallpaper-derived `primary` / `secondary` / `surfaceContainer` tonal roles on Android 12+ where brand guidelines permit, with a verified static fallback palette for Android 11 and below or strict brand surfaces.
