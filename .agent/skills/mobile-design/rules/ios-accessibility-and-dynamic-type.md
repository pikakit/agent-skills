---
title: "Design iOS Accessibility, VoiceOver, and Dynamic Type"
summary: "Support iOS VoiceOver labels/traits/grouping, full Dynamic Type scaling through AX5 without clipping, Reduce Motion, and Increase Contrast across every screen."
kind: reference
impact: high
tags:
  - mobile-ux
  - ios
  - accessibility
  - voiceover
  - dynamic-type
applies_to:
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Accessibility"
    url: "https://developer.apple.com/design/human-interface-guidelines/accessibility"
  - title: "Apple HIG: Typography"
    url: "https://developer.apple.com/design/human-interface-guidelines/typography"
  - title: "W3C WCAG 2.2 Quick Reference"
    url: "https://www.w3.org/WAI/WCAG22/quickref/"
---

# Design iOS Accessibility, VoiceOver, and Dynamic Type

## Guidance

iOS accessibility settings are used daily by a large share of users — especially larger Dynamic Type sizes, Bold Text, and Reduce Motion. Designing for them from the start prevents broken layouts and App Store compliance risks.

### VoiceOver Semantics & Focus Order

- **Every non-text control needs an `accessibilityLabel`**: Provide concise nouns/verbs (`"Close modal"`, `"Add to cart"`) without redundant words like `"button"` (VoiceOver appends the trait automatically).
- **Group composite cards**: Combine an avatar, title, subtitle, and timestamp inside one logical focus target (`accessibilityElement(children: .combine)`) so VoiceOver users do not swipe 5 times per list row; expose secondary row actions via `accessibilityCustomActions`.
- **Hide decorative assets**: Mark purely visual dividers, illustrations, and redundant icons as hidden (`accessibilityHidden(true)`).
- **Announce live state changes**: Set `accessibilityValue` on sliders, toggles, and progress bars, and post announcements when asynchronous errors or banners appear.

### Dynamic Type (Mandatory Scaling up to AX5)

- Use semantic text styles (`.body`, `.headline`, `.subheadline`, `.caption`) or scale custom fonts relative to a semantic style (`.font(.custom("...", size: 17, relativeTo: .body))` / `UIFontMetrics`). Never lock fonts to fixed pixel sizes or disable scaling (`allowFontScaling={false}`).
- **Reflow at Accessibility sizes (AX1–AX5)**:
  - Never fix heights on containers holding text; allow wrapping (`lineLimit(nil)` where feasible).
  - Switch horizontal multi-column rows (e.g., label + value, or side-by-side buttons) to vertical stacks (`ViewThatFits` or `dynamicTypeSize.isAccessibilitySize`) when text grows large.
  - Scale inline SF Symbols with text so icons remain balanced.

### Motion, Contrast & Visual Preferences

- **Reduce Motion**: Replace zooms, parallax, and slide transitions with gentle cross-fades or instant state changes when `accessibilityReduceMotion` is enabled.
- **Increase Contrast & Reduce Transparency**: Avoid relying on translucent blurs for legibility; provide solid high-contrast surface fallbacks.
- **Differentiate Without Color**: Pair red/green status indicators with icons, shapes, or text labels.
