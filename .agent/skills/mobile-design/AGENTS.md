# Mobile Design Agent Rules

> Generated from 10 source rules for mobile-design v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Design Android Accessibility, TalkBack, and Font Scaling](rules/android-accessibility-and-talkback.md) | Guarantee 48x48dp interactive hitboxes, TalkBack contentDescription and semantic grouping, sp-based scaling up to 200%, and animator scale respect on Android. |
| high | reference | [Design iOS Accessibility, VoiceOver, and Dynamic Type](rules/ios-accessibility-and-dynamic-type.md) | Support iOS VoiceOver labels/traits/grouping, full Dynamic Type scaling through AX5 without clipping, Reduce Motion, and Increase Contrast across every screen. |
| high | reference | [Reject Mobile UX Anti-Patterns and Mobile Web Layout Traps](rules/mobile-ux-anti-patterns.md) | Prevent undersized hitboxes, disabled pinch-zoom, sub-16px iOS inputs, fixed overlays inside transformed ancestors, cross-platform chrome confusion, and missing empty/offline states. |
| critical | reference | [Design for Touch Ergonomics, Thumb Zones, Gestures, and Haptics](rules/touch-ergonomics-and-gestures.md) | Size every mobile hitbox to at least 44x44pt (iOS) / 48x48dp (Android) with >=8-12px spacing, anchor primary actions in the bottom thumb arc, pair gestures with tap fallbacks, and match OS haptic sema |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Follow Android Material Design 3 Layout and Component Patterns](rules/android-material3-layout-and-components.md) | Structure Android interfaces with an 8dp grid, edge-to-edge WindowInsets, adaptive Navigation Bar/Rail across window size classes, Material 3 components, and Predictive Back. |
| standard | reference | [Follow iOS Human Interface Guidelines for Layout and Components](rules/ios-hig-layout-and-components.md) | Honor iOS Safe Areas, Dynamic Island, 16pt margins, <=5 bottom tabs, collapsing large navigation titles, sheet detents, context menus, and SF Symbols. |
| standard | reference | [Design Mobile Color, OLED Dark Mode, and Outdoor Contrast](rules/mobile-color-and-outdoor-contrast.md) | Maintain daylight readability with >=4.5:1 text contrast (7:1 outdoors), OLED-conscious elevated dark surfaces, iOS semantic colors, Material You dynamic tokens, and colorblind-safe states. |
| standard | decision | [Select Mobile Navigation Topology and Back Behavior](rules/mobile-navigation-ux.md) | Choose bottom tabs (3-5 peer roots), stacks, drawers, or modal sheets based on information architecture, preserve per-tab state, and design URL-addressable routes from day one. |
| standard | reference | [Configure Mobile Typography, System Fonts, and Anti-Zoom Inputs](rules/mobile-typography-and-scaling.md) | Default to system fonts (SF Pro/Roboto) with 16-17pt/sp body baselines, full Dynamic Type/sp scaling, >=16px mobile web form inputs to prevent iOS Safari zoom, and tabular numerals. |
| standard | process | [Audit Mobile UX, Viewports, Safe Areas, and Accessibility](rules/mobile-ux-debugging.md) | Run mobile-audit CLI static checks alongside real-device verification of touch targets, safe areas, iOS Safari keyboard/zoom behavior, 200% scaling, and VoiceOver/TalkBack traversal. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
