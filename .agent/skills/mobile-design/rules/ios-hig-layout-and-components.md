---
title: "Follow iOS Human Interface Guidelines for Layout and Components"
summary: "Honor iOS Safe Areas, Dynamic Island, 16pt margins, <=5 bottom tabs, collapsing large navigation titles, sheet detents, context menus, and SF Symbols."
kind: reference
impact: standard
tags:
  - mobile-ux
  - ios
  - hig
  - layout
  - components
applies_to:
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Designing for iOS"
    url: "https://developer.apple.com/design/human-interface-guidelines/designing-for-ios"
  - title: "Apple HIG: Layout"
    url: "https://developer.apple.com/design/human-interface-guidelines/layout"
  - title: "Apple HIG: SF Symbols"
    url: "https://developer.apple.com/design/human-interface-guidelines/sf-symbols"
---

# Follow iOS Human Interface Guidelines for Layout and Components

## Guidance

iOS users expect clarity, deference to content, fluid spring physics, and familiar system controls rather than custom Android-ported chrome.

### Safe Areas, Margins & Visual Hierarchy

- **Always respect Safe Area insets**: Keep interactive controls clear of the status bar, Dynamic Island / notch at the top, and the home indicator bar at the bottom (`SafeAreaView` / SwiftUI default safe area / CSS `env(safe-area-inset-*)`). Let scrollable backgrounds extend edge-to-edge behind translucent bars.
- **Standard margins**: Use `16pt` horizontal margins on compact iPhones (`20pt` on larger screens / grouped inset lists) and an `8pt` spatial rhythm (`4pt` micro spacing).
- **Inset grouped lists**: Prefer iOS inset-grouped list styling for settings, accounts, and structured forms rather than heavy Android elevation shadows.

### Navigation & Modal Presentation Idioms

- **Tab Bar**: Keep **3–5 top-level destinations** at the bottom with icon + short 1-word label. Avoid hamburger drawers on iOS when tabs fit.
- **Navigation Bar**: Use Large Titles on root list screens that smoothly collapse to inline titles on scroll; keep the top-left Back button with interactive left-edge swipe-back enabled.
- **Sheets & Detents**: Present focused sub-tasks (filters, pickers, quick creation) in sheets with medium/large detents and grabber handles; allow pull-down dismissal unless unsaved changes require a confirmation action sheet.
- **Contextual Patterns**: Use native trailing/leading swipe actions on list rows, long-press Context Menus with preview + haptic pop, and pull-to-refresh on feeds.

### System Components & SF Symbols

- Use **SF Symbols** for iconography so weight, optical alignment, and Dynamic Type scaling match SF Pro text automatically (`renderingMode`: monochrome, hierarchical, palette, or multicolor).
- Avoid Material floating action buttons (FABs) on iOS when a Navigation Bar trailing `+` button or bottom toolbar action matches iOS expectations better.
- Pair iOS semantic system colors (`label`, `secondaryLabel`, `systemBackground`, `secondarySystemBackground`, `separator`) so light, dark, and elevated sheet contexts adapt automatically.
