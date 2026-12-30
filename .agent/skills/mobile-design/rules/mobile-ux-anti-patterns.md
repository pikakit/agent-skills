---
title: "Reject Mobile UX Anti-Patterns and Mobile Web Layout Traps"
summary: "Prevent undersized hitboxes, disabled pinch-zoom, sub-16px iOS inputs, fixed overlays inside transformed ancestors, cross-platform chrome confusion, and missing empty/offline states."
kind: reference
impact: high
tags:
  - mobile-ux
  - anti-patterns
  - mobile-web
  - review
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Designing for iOS"
    url: "https://developer.apple.com/design/human-interface-guidelines/designing-for-ios"
  - title: "Android Mobile Design: Layout Basics"
    url: "https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics"
  - title: "web.dev: Accessible Tap Targets"
    url: "https://web.dev/articles/accessible-tap-targets"
---

# Reject Mobile UX Anti-Patterns and Mobile Web Layout Traps

## Guidance

Reject these recurring mobile UX and mobile-web layout defects during design review and implementation.

### Critical Touch, Viewport & CSS Traps

| Anti-Pattern | Failure Mode | Required Fix |
|---|---|---|
| `24–32px` icon buttons without expanded hit area | High mistap rate on 7mm fingertips | Enforce `44×44pt` (iOS) / `48×48dp` (Android) / `44×44px` hitbox + `>= 8px` gap |
| `user-scalable=no` or `maximum-scale=1.0` | Blocks pinch-to-zoom for low-vision users (WCAG fail) | Remove zoom locks; keep form inputs `>= 16px` to prevent iOS Safari focus zoom |
| `position: fixed` modal/drawer inside a `transform` / `filter` / `perspective` ancestor | Browser creates a new containing block — overlay clips or scrolls off-screen | Mount sheets/modals via a root portal (`document.body` / top-level native modal) |
| Using `100vh` on mobile browsers | Dynamic browser address/toolbars crop bottom CTAs | Use `100dvh` (`svh` for stable initial hero) + `env(safe-area-inset-bottom)` |
| Ignoring notch / Dynamic Island / gesture bar | Headers collide with clock/camera; bottom CTAs sit under home bar | Pad within Safe Areas / `WindowInsets` / `env(safe-area-inset-*)` |

### Platform Fidelity & Interaction Traps

- **Cross-platform chrome cloning**: Don't force iOS-only segmented controls and top-left chevrons onto Material 3 Android apps, or Material FABs and hamburger drawers onto simple 4-tab iOS apps, unless deliberate brand UX justifies it.
- **Hover-only or gesture-only UX**: Never hide controls behind `:hover` or make swipe/long-press the sole path without a visible button alternative.
- **Desktop table/form dumps**: Convert wide multi-column desktop tables into scannable cards or prioritized summary rows; break long forms into focused steps with appropriate virtual keyboard types (`email`, `numeric`, `tel`, `autocomplete`).
- **Happy-path-only screens**: Every screen must define five states explicitly — **loading** (sized skeleton), **populated**, **empty** (helpful next action), **error** (plain recovery CTA), and **offline** (clear banner + cached data).
- **Locked font scaling or fixed-height text containers**: Always reflow cleanly at Dynamic Type XXXL and Android 200% font scale.
