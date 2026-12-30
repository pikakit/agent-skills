---
title: "Audit Mobile UX, Viewports, Safe Areas, and Accessibility"
summary: "Run mobile-audit CLI static checks alongside real-device verification of touch targets, safe areas, iOS Safari keyboard/zoom behavior, 200% scaling, and VoiceOver/TalkBack traversal."
kind: process
impact: standard
tags:
  - mobile-ux
  - audit
  - debugging
  - accessibility
  - viewport
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple HIG: Accessibility"
    url: "https://developer.apple.com/design/human-interface-guidelines/accessibility"
  - title: "Android Mobile Design: Accessibility Guide"
    url: "https://developer.android.com/design/ui/mobile/guides/foundations/accessibility"
  - title: "web.dev: Learn Responsive Design"
    url: "https://web.dev/learn/design"
---

# Audit Mobile UX, Viewports, Safe Areas, and Accessibility

## Preconditions

- Identify target surfaces: native iOS, native Android, cross-platform (RN/Flutter), and/or responsive mobile web/PWA.
- Prepare at least one compact viewport (`375×667` / `390×844` iOS and `360×800` Android) and real devices or emulators with VoiceOver / TalkBack available.

## Procedure

1. **Run Static `mobile-audit` Verification**:
   ```bash
   node --import tsx .agent/skills/mobile-design/scripts/mobile_audit.ts [targetDir] --format text
   ```
   Review every reported viewport, manifest, touch-target, safe-area, or input font-size finding (remember static checks cover config/templates only — never claim visual sign-off from static audit alone).
2. **Verify Mobile Web Viewport & Keyboard Behavior (if web/PWA)**:
   - Confirm `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` has no `user-scalable=no` or `maximum-scale=1`.
   - Tap every `<input>`, `<select>`, and `<textarea>` on iOS Safari to confirm zero auto-zoom (`font-size >= 16px`), proper virtual keyboard (`inputMode`), and that sticky submit buttons stay visible above the software keyboard.
   - Open every sheet/modal/toast and verify root portal mounting (not trapped inside a transformed parent) and `env(safe-area-inset-*)` clearance.
3. **Verify Ergonomics, Contrast & Extreme Text Scaling**:
   - Inspect all primary actions on compact screens (`<= 390px` wide) for `44pt`/`48dp` hit areas, `>= 8px` gaps, and thumb-zone reachability.
   - Switch to **Dynamic Type AX3/AX5 (iOS)** and **200% font scale (Android)** and verify zero overlapping text, clipped buttons, or horizontal page overflow.
   - Toggle Dark Mode and Reduce Motion; verify daylight-safe contrast (`>= 4.5:1`) and calm transitions.
4. **Run Screen Reader & Empty/Offline Pass**:
   - Traverse the primary flow end-to-end using VoiceOver (iOS) or TalkBack (Android) verifying logical focus order, grouped list items, and clear error announcements.
   - Toggle airplane mode to confirm offline banner, cached rendering, and graceful retry states.

## Rollback

If a layout or portal fix breaks desktop responsive breakpoints or scroll locking, revert the scoped stylesheet/component change and isolate mobile adjustments behind container/viewport queries or platform guards.

## Exit Gate

`mobile-audit` exits `0` (or `SKIPPED` only when non-web native app), zero clipped/overlapping layouts occur at extreme text scaling, iOS/Android safe areas and keyboard interactions work cleanly, and VoiceOver/TalkBack complete the primary task without traps.
