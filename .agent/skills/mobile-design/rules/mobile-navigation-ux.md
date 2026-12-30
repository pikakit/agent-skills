---
title: "Select Mobile Navigation Topology and Back Behavior"
summary: "Choose bottom tabs (3-5 peer roots), stacks, drawers, or modal sheets based on information architecture, preserve per-tab state, and design URL-addressable routes from day one."
kind: decision
impact: standard
tags:
  - mobile-ux
  - navigation
  - tabs
  - modals
  - decision
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Tab Bars"
    url: "https://developer.apple.com/design/human-interface-guidelines/tab-bars"
  - title: "Apple HIG: Navigation and Search"
    url: "https://developer.apple.com/design/human-interface-guidelines/navigation-and-search"
  - title: "Material Design 3: Navigation Bar"
    url: "https://m3.material.io/components/navigation-bar/overview"
  - title: "Material Design 3: Navigation Drawer"
    url: "https://m3.material.io/components/navigation-drawer/overview"
---

# Select Mobile Navigation Topology and Back Behavior

## Decision

Match mobile navigation patterns to hierarchy depth and switching frequency rather than defaulting to a web hamburger menu:

| Pattern | Optimal Structure | Key UX Invariant |
|---|---|---|
| **Bottom Tab Bar / Navigation Bar** | **3–5** peer top-level sections switched frequently | Always show icon + clear label; preserve each tab's independent stack and scroll position; tapping active tab scrolls to top or pops to tab root |
| **Stack Navigation (Push/Pop)** | Hierarchical drill-down (List → Detail → Sub-detail) | Support iOS left-edge swipe-back and Android Predictive Back; keep stack depth shallow (≤ 4 levels) |
| **Navigation Drawer / Rail** | **6+** secondary sections, workspace switchers, or admin tools | Pair with Navigation Rail/Permanent Drawer on tablets; avoid hiding core consumer destinations in a phone drawer |
| **Modal / Bottom Sheet** | Focused self-contained tasks (checkout step, filter, composer) | Clear dismiss affordance (Cancel/Close/Swipe down); prompt before discarding unsaved form edits |

## Use When

- Use a **Bottom Tab Bar** for primary consumer and SaaS mobile apps with 3–5 distinct peer destinations.
- Use **Bottom Sheets** for transient filters, option pickers, and quick single-screen actions that keep the parent context visible behind a scrim.
- Design every core screen with a clean **canonical URL path** (`/items/:id`, `/orders/:id`) from day one so Universal Links, App Links, and push taps land cleanly inside the right parent stack.

## Avoid When

- Avoid hamburger drawers as primary navigation for 3–5 peer sections — hidden drawers cut destination discoverability sharply.
- Avoid putting > 5 items in a phone bottom tab bar (truncates labels and violates 44pt/48dp hit targets).
- Avoid nesting deep tabs inside tabs or opening full-screen modals for simple drill-down navigation.

## Trade-offs

- **Persistent tab bar vs full-screen focus**: Showing tabs everywhere speeds cross-section switching, but hiding the tab bar inside focused detail/checkout/media flows reclaims vertical space and reduces accidental tab jumps.
- **Drawer capacity vs thumb reach**: Drawers scale to many destinations and workspace pickers, but top-left menu triggers sit in the hardest thumb zone on tall phones.

## Verification

Walk every primary user journey and deep link on both iOS and Android: confirm tab state persists across switches, tapping the active tab returns to top/root, Back behaves natively without loops, and modal dismissal protects unsaved changes.
