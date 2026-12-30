---
name: mobile-design
description: Platform-aware iOS and Android UX for navigation, touch targets, accessibility, typography, and mobile layouts. Not for build or release work.
metadata:
  id: mobile-design
  schema_version: "2.0.0"
  type: hybrid
  category: mobile
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [mobile UX, iOS design, Android design, touch target, mobile navigation]
  negative_triggers: [mobile build pipeline, backend-only service, desktop-only web layout]
  coordinates_with: [mobile-developer, design-system, test-architect]
  capabilities: [select platform interaction patterns, review mobile accessibility, specify mobile navigation and layout]
  entrypoints:
    mobile-audit: {script: .agent/skills/mobile-design/scripts/mobile_audit.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [android, ios]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Mobile Design

Design touch-first, platform-faithful UX for iOS, Android, and mobile web honoring thumb ergonomics, safe areas, Dynamic Type scaling, and native navigation idioms.

## Core Ergonomics & Platform Invariants

1. **Touch & Thumb Zone**: Minimum hitboxes **44×44pt (iOS HIG)** / **48×48dp (Android Material 3)** / **44×44px (mobile web)** with ≥ 8–12px gap. Put primary nav/CTAs in the bottom thumb arc; never depend on `:hover`; pair every gesture with a visible tap alternative.
2. **Safe Areas & Mobile Web Traps**:
   - Honor notches, Dynamic Island, and home indicators (`SafeAreaView`, `WindowInsets`, CSS `env(safe-area-inset-*)`, `100dvh`).
   - **iOS Safari Anti-Zoom**: Keep `<input>`, `<select>`, and `<textarea>` at **`font-size >= 16px`** so Safari never auto-zooms — NEVER set `user-scalable=no` or `maximum-scale=1.0`.
   - **Portal Modals Outside Transforms**: Ancestors with `transform`/`filter`/`perspective` break `position: fixed`; mount sheets/modals via root portals.
3. **Platform Fidelity**: iOS follows HIG (bottom tabs ≤ 5, edge-swipe back, SF Symbols, detents, Dynamic Type through AX5); Android follows Material 3 (8dp grid, nav bar/rail across window size classes, Predictive Back, Material Symbols, TalkBack & 200% `sp` scaling). Require daylight contrast (`>= 4.5:1`) and loading/empty/error/offline states.

## Workflow

1. Confirm target platforms (`iOS`, `Android`, mobile web/PWA) and usage context (one-handed, outdoor, offline).
2. Choose native navigation topology and specify hitboxes, safe areas, Dynamic Type / `sp` scaling, and error/retry states.
3. Run the `mobile-audit` CLI below for viewport/manifest checks and validate touch, extreme scaling, and VoiceOver/TalkBack on devices.

## CLI

```bash
# Direct / consumer repo execution
node --import tsx .agent/skills/mobile-design/scripts/mobile_audit.ts [targetDir] [--root <dir>] [--format text|json]

# Integrated kit checklist / verification suite
npm run checklist -- [project]
npm run verify -- [project] --url <url>
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints warnings in text mode), `1` mobile config errors found, `2` invalid flags or runtime error.

## LLM Red Flags

- `24–32px` icon buttons without `44pt`/`48dp` hitboxes or `< 8px` inter-target gaps.
- `user-scalable=no` or sub-16px mobile web form inputs triggering iOS Safari zoom jumps.
- Mounting `position: fixed` overlays inside CSS-transformed ancestors or using `100vh` instead of `100dvh`.
- Porting iOS chrome to Android (or vice versa), locking Dynamic Type/`sp` scaling, or omitting tap fallbacks for gestures.

## Resource Map (10 Rules + Script)

Load only the active category; compiled summary in [AGENTS.md](AGENTS.md).

| Category (Count) | Rules & Tool |
|---|---|
| **Touch & Ergonomics (2)** | [touch-ergonomics-and-gestures](rules/touch-ergonomics-and-gestures.md), [mobile-ux-anti-patterns](rules/mobile-ux-anti-patterns.md) |
| **iOS HIG & A11y (2)** | [ios-hig-layout-and-components](rules/ios-hig-layout-and-components.md), [ios-accessibility-and-dynamic-type](rules/ios-accessibility-and-dynamic-type.md) |
| **Android M3 & A11y (2)** | [android-material3-layout-and-components](rules/android-material3-layout-and-components.md), [android-accessibility-and-talkback](rules/android-accessibility-and-talkback.md) |
| **Navigation, Color & Type (3)** | [mobile-navigation-ux](rules/mobile-navigation-ux.md), [mobile-color-and-outdoor-contrast](rules/mobile-color-and-outdoor-contrast.md), [mobile-typography-and-scaling](rules/mobile-typography-and-scaling.md) |
| **Audit & Tool (1 + CLI)** | [mobile-ux-debugging](rules/mobile-ux-debugging.md), [mobile_audit.ts](scripts/mobile_audit.ts) |

## Boundaries

- Route native/RN/Flutter implementation, storage, deep links, and signing to `mobile-developer`; route cross-platform token architecture to `design-system`; route E2E test plans to `test-architect`.
