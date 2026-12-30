---
title: "Design for Touch Ergonomics, Thumb Zones, Gestures, and Haptics"
summary: "Size every mobile hitbox to at least 44x44pt (iOS) / 48x48dp (Android) with >=8-12px spacing, anchor primary actions in the bottom thumb arc, pair gestures with tap fallbacks, and match OS haptic semantics."
kind: reference
impact: critical
tags:
  - mobile-ux
  - touch-targets
  - thumb-zone
  - gestures
  - haptics
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Gestures"
    url: "https://developer.apple.com/design/human-interface-guidelines/gestures"
  - title: "Apple HIG: Playing Haptics"
    url: "https://developer.apple.com/design/human-interface-guidelines/playing-haptics"
  - title: "Material Design 3: Interaction & Gestures"
    url: "https://m3.material.io/foundations/interaction/gestures"
  - title: "web.dev: Accessible Tap Targets"
    url: "https://web.dev/articles/accessible-tap-targets"
---

# Design for Touch Ergonomics, Thumb Zones, Gestures, and Haptics

## Guidance

Human fingertips have a ~7mm contact area, occlude the tapped element, and lack hover precision. Touch UX requires larger hit areas, clear spacing, bottom-anchored primary controls, and visible affordances.

### Minimum Hit Targets & Spacing

| Platform | Minimum Hitbox | Recommended Primary CTA | Minimum Inter-Target Gap |
|---|---|---|---|
| **iOS (HIG)** | `44 × 44 pt` | `48–56 pt` height | `8–12 pt` |
| **Android (Material 3)** | `48 × 48 dp` | `48–56 dp` height | `8–12 dp` |
| **Mobile Web (WCAG 2.2)** | `44 × 44 px` (AAA / mobile standard; 24px AA floor is too small for thumbs) | `48 px` height | `8 px` |

- Decouple visual icon size (`20–24px`) from its tappable hitbox (`44–48px`) using padding, SwiftUI `.contentShape(Rectangle())`, Compose `minimumInteractiveComponentSize()`, or RN `hitSlop`.
- Never place destructive buttons (Delete, Sign Out) directly adjacent to primary confirmation actions without visual separation or confirmation.

### Thumb Zone Anatomy (>6" Phones)

- **Easy natural arc (bottom 40% of screen)**: Place bottom tab bars, primary CTAs, composer inputs, and floating actions here.
- **Stretch zone (middle)**: Scrollable content, cards, secondary filters.
- **Hard-to-reach top corners**: Reserve for infrequent actions (Settings, Help) or mirror them inside bottom sheets/menus; never require two-handed reach for repetitive actions.

### Touch Feedback, Gestures & Haptics

- **Zero hover dependency**: Never hide tooltips, actions, or menus behind `:hover`. Provide immediate active/pressed feedback (`<100ms` ripple, opacity, or subtle scale) on touch-down.
- **Visible tap fallback for every gesture**: Swipe-to-delete, long-press menus, pinch-to-zoom, and double-tap are accelerators, never the only way to complete a task — users with motor impairments or unfamiliar with hidden gestures need a discoverable button or overflow menu.
- **Platform gesture fidelity**: Never hijack iOS left-edge swipe-back or Android system edge-swipe Predictive Back with horizontal carousels pinned to the screen edge.
- **Purposeful haptics**: Map intensity to event semantics — selection ticks (`UISelectionFeedbackGenerator` / `CLOCK_TICK`) for pickers, light/medium impact for toggles and drag snaps, notification haptics (`success` / `warning` / `error`) for outcomes. Never vibrate on routine button taps or ignore user system haptic settings.
