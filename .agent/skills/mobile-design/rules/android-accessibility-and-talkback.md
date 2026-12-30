---
title: "Design Android Accessibility, TalkBack, and Font Scaling"
summary: "Guarantee 48x48dp interactive hitboxes, TalkBack contentDescription and semantic grouping, sp-based scaling up to 200%, and animator scale respect on Android."
kind: reference
impact: high
tags:
  - mobile-ux
  - android
  - accessibility
  - talkback
applies_to:
  - android
last_reviewed: "2026-12-30"
sources:
  - title: "Android Mobile Design: Accessibility Guide"
    url: "https://developer.android.com/design/ui/mobile/guides/foundations/accessibility"
  - title: "Material Design 3: Accessible Design Overview"
    url: "https://m3.material.io/foundations/accessible-design/overview"
  - title: "W3C WCAG 2.2 Quick Reference"
    url: "https://www.w3.org/WAI/WCAG22/quickref/"
---

# Design Android Accessibility, TalkBack, and Font Scaling

## Guidance

Android accessibility depends on TalkBack linear traversal, `48×48dp` touch minimums, non-linear `sp` font scaling (up to 200% on Android 14+), and Switch Access / keyboard navigation.

### TalkBack Semantics & Traversal Order

- **Descriptive `contentDescription`**: Supply concise labels for every icon button, image conveying meaning, and custom canvas control; set `contentDescription = null` (or `importantForAccessibility="no"`) on purely decorative graphics.
- **Merge related card elements**: Use `Modifier.semantics(mergeDescendants = true)` in Compose (or container focusability in Views) so TalkBack reads a complete list item in one swipe rather than fragmenting title, price, and badge into separate stops.
- **Mark section headings & states**: Tag section headers with `heading()` semantics so TalkBack users can jump by headings, and expose dynamic state (`stateDescription` for checked/expanded/selected, `liveRegion` for inline validation errors).
- **Custom click labels**: Replace generic `"Double tap to activate"` with action-specific descriptions (e.g., `"Double tap to archive message"`).

### Touch Targets & `sp` Font Scaling

- **Minimum `48×48dp` hit area** for every clickable or toggleable widget, with at least `8dp` between adjacent targets. In Compose, apply `clickable` before outer spacing or rely on `minimumInteractiveComponentSize()`.
- **Always size typography in `sp` (never `dp`)**: Verify screens at **200% font scale** and **Largest Display Size**; ensure buttons expand vertically or wrap cleanly, scrollable parents prevent off-screen clipping, and bottom bars remain legible without truncated labels.
- **Non-linear scaling awareness (Android 14+)**: Body text scales more aggressively than already-huge display headings; avoid hardcoded line-height pixel offsets that collapse lines at 200%.

### Motion, Contrast & Verification Tools

- Respect Android's *Remove animations* / Animator duration scale (`0x`) by skipping non-essential transitions and disabling auto-advancing carousels.
- Audit every key screen with **Android Accessibility Scanner** and a real **TalkBack** pass (eyes-closed swipe traversal + double-tap activation) before release.
