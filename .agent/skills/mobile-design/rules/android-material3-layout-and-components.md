---
title: "Follow Android Material Design 3 Layout and Component Patterns"
summary: "Structure Android interfaces with an 8dp grid, edge-to-edge WindowInsets, adaptive Navigation Bar/Rail across window size classes, Material 3 components, and Predictive Back."
kind: reference
impact: standard
tags:
  - mobile-ux
  - android
  - material-3
  - layout
  - components
applies_to:
  - android
last_reviewed: "2026-12-30"
sources:
  - title: "Android Mobile Design: Layout Basics"
    url: "https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics"
  - title: "Material Design 3: Navigation Bar Overview"
    url: "https://m3.material.io/components/navigation-bar/overview"
  - title: "Material Design 3: Navigation Rail Overview"
    url: "https://m3.material.io/components/navigation-rail/overview"
  - title: "Android Predictive Back Gesture Design"
    url: "https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture"
---

# Follow Android Material Design 3 Layout and Component Patterns

## Guidance

Android spans compact phones, foldables, and tablets. Material Design 3 provides adaptive layout rules, tonal surface hierarchy, and system navigation conventions that feel native across Android devices.

### Layout Grid, Edge-to-Edge & Adaptive Window Size Classes

- **8dp base grid (4dp micro spacing)** and `16dp` compact margins (`24dp` on medium/expanded screens).
- **Edge-to-edge drawing**: Extend backgrounds under the transparent status bar and gesture navigation bar while keeping interactive content padded inside `WindowInsets` safe areas.
- **Adapt navigation to window width**:
  - **Compact (`< 600dp`, phones)**: Bottom **Navigation Bar** (3–5 destinations, active pill indicator, 80dp height).
  - **Medium (`600–839dp`, foldables / small tablets)**: Left **Navigation Rail** (plus optional FAB in rail header).
  - **Expanded (`>= 840dp`, tablets / desktop)**: Permanent **Navigation Drawer** + two-pane list-detail canonical layout.

### Material 3 Components & Surface Hierarchy

- **Tonal elevation over harsh drop shadows**: Material 3 distinguishes surfaces with subtle tonal container steps (`surface`, `surfaceContainerLow`, `surfaceContainer`, `surfaceContainerHigh`) paired with subtle elevation where needed.
- **FAB & Extended FAB**: Reserve at most one Floating Action Button per screen for the single primary constructive action (Compose, Create, Add); collapse Extended FAB to icon-only on scroll if space is tight.
- **Feedback components**: Use **Snackbars** (bottom, auto-dismissing, optional single Undo action, positioned above bottom bar/FAB) for transient feedback; use **Modal Bottom Sheets** for contextual pickers/actions; reserve **Dialogs** for blocking confirmations.
- **Material Symbols & Ripple**: Use Material Symbols with consistent optical weight (`24dp` standard icon inside `48dp` target) and preserve native Material ripple/state layers on press.

### System Back & Predictive Back

- Respect Android's universal system Back gesture (both left and right edges on gesture nav). Support **Predictive Back** animations so users preview returning to the previous screen or home screen before lifting their thumb — never trap users with silent back-button overrides.
