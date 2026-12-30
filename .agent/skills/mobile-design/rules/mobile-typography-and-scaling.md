---
title: "Configure Mobile Typography, System Fonts, and Anti-Zoom Inputs"
summary: "Default to system fonts (SF Pro/Roboto) with 16-17pt/sp body baselines, full Dynamic Type/sp scaling, >=16px mobile web form inputs to prevent iOS Safari zoom, and tabular numerals."
kind: reference
impact: standard
tags:
  - mobile-ux
  - typography
  - dynamic-type
  - safari-anti-zoom
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Typography"
    url: "https://developer.apple.com/design/human-interface-guidelines/typography"
  - title: "Material Design 3: Typography Overview"
    url: "https://m3.material.io/styles/typography/overview"
  - title: "Jetpack Compose Text Styling Guide"
    url: "https://developer.android.com/develop/ui/compose/text/style-text"
  - title: "web.dev: Best Practices for Fonts"
    url: "https://web.dev/articles/font-best-practices"
---

# Configure Mobile Typography, System Fonts, and Anti-Zoom Inputs

## Guidance

Small viewports, shorter reading distances (~30cm), and frequent motion make mobile typography far less forgiving than desktop screens.

### System Fonts vs Custom Fonts

- **Default to native system fonts**: **SF Pro** (iOS) and **Roboto** (Android) ship preinstalled (zero download latency), support full Unicode/CJK scripts, offer optical sizing (`Display` vs `Text`), and align naturally with OS chrome.
- **When using a brand font**: Limit to ≤ 2 weights (or one variable WOFF2/TTF file), subset unused glyphs, preload critical web fonts with `font-display: swap`, and keep native fallback stacks clean so text renders immediately.

### Readable Scale & Formatting Rules

| Role | iOS Default | Android M3 Default | Mobile Web Floor |
|---|---|---|---|
| **Body** | `17pt` (`.body`) | `16sp` (`bodyLarge`) / `14sp` (`bodyMedium`) | `16px` (`1rem`) |
| **Secondary / Meta** | `13–15pt` (`.footnote`/`.subheadline`) | `12–14sp` | `13–14px` |
| **Minimum Legible** | `11–12pt` (captions/badges only) | `12sp` | `12px` |

- **iOS Safari Anti-Zoom Invariant (Mobile Web)**: Keep `<input>`, `<select>`, and `<textarea>` at **`font-size >= 16px`** so iOS Safari never auto-zooms the viewport on focus. **NEVER** work around zoom by setting `user-scalable=no` or `maximum-scale=1.0` in `<meta name="viewport">` — disabling pinch-zoom violates WCAG 1.4.4.
- **Line height & measure**: Use `1.35–1.5` line height for body prose (`1.15–1.25` for headings) and target `35–50` characters per line on phone portraits.
- **Tabular numerals (`tabular-nums` / `tnum`)**: Always enable monospaced digits for prices, balances, countdowns, and metric tables so changing digits never jitter horizontally.
- **Dark-mode weight tuning**: Light text on dark backgrounds blooms optically; avoid ultra-thin (`100–200`) weights and consider slightly lighter tracking/line-height adjustments so paragraphs stay crisp.
