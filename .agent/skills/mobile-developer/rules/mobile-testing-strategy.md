---
title: "Execute a Layered Mobile Testing Strategy"
summary: "Balance fast unit/component tests (Jest/RNTL, flutter_test, XCTest, JUnit) with real-device native E2E flows (Maestro, Detox, XCUITest, Espresso), offline simulations, and accessibility scans."
kind: process
impact: standard
tags:
  - mobile
  - testing
  - e2e
  - accessibility
  - qa
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Android Testing Fundamentals"
    url: "https://developer.android.com/training/testing/fundamentals"
  - title: "Apple XCTest Documentation"
    url: "https://developer.apple.com/documentation/xctest"
  - title: "Flutter Testing Overview"
    url: "https://docs.flutter.dev/testing/overview"
---

# Execute a Layered Mobile Testing Strategy

## Preconditions

- Confirm target frameworks (RN/Expo, Flutter, native iOS/Android), supported OS minimum versions, and available simulators/emulators or physical test devices.
- Ensure critical user journeys (auth, offline mutation + sync, deep link cold start, checkout/core flow) are listed as explicit acceptance criteria.

## Procedure

1. **Unit & Domain Logic (~65% of suite)**: Test repositories, sync conflict resolvers, formatters, reducers, and ViewModels in isolation using Jest/Vitest (RN), `flutter_test` (Flutter), XCTest/Swift Testing (iOS), or JUnit + Turbine (Android). Never rely on browser-only tools (Cypress/Playwright web) to test native mobile code.
2. **Component & Widget Tests (~25%)**: Exercise real UI states (loading, empty, error, offline, large text) with React Native Testing Library, `testWidgets` (Flutter), or Compose UI Test (`createComposeRule`). Assert by accessibility role/label rather than brittle internal tree indices.
3. **Native E2E on Simulators & Real Devices (~10%)**: Cover top 3–5 revenue/critical paths using **Maestro** (cross-platform YAML flows), **Detox** (RN), **XCUITest** (iOS), or **Espresso/UI Automator** (Android). Run at least one smoke pass on physical hardware (iOS + mid-tier Android) before release to catch GPU, camera, push, biometric, and thermal issues hidden by emulators.
4. **Offline, Process-Death & Accessibility Verification**:
   - Toggle airplane mode and high-latency throttling (Xcode Network Link Conditioner / Android Emulator speed throttling) during mutations, then kill and relaunch the app to confirm outbox durability and state restoration.
   - Run **Xcode Accessibility Inspector** (VoiceOver + Dynamic Type XXXL) and **Android Accessibility Scanner** (TalkBack + 200% font scale + touch target audit).

## Rollback

If a flaky E2E test blocks CI without indicating an app defect, quarantine the single test with a tracked issue and deterministic wait replacement (never `sleep(5000)`) while keeping unit, component, and manual device smoke gates active.

## Exit Gate

Release candidates pass 100% of unit/component suites, critical native E2E flows on both iOS and Android, offline + process-death recovery checks, and zero critical Accessibility Inspector / Scanner violations.
