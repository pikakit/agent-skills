---
title: "Choose Mobile Framework, State, and Storage Architecture"
summary: "Select between React Native/Expo CNG, Flutter (Impeller), or Native SwiftUI/Compose based on team skills, OS API depth, rendering budget, and offline needs."
kind: decision
impact: high
tags:
  - mobile
  - architecture
  - decision
  - react-native
  - flutter
  - native
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "React Native New Architecture Overview"
    url: "https://reactnative.dev/architecture/landing-page"
  - title: "Android App Architecture Guide"
    url: "https://developer.android.com/topic/architecture"
  - title: "Flutter Impeller Rendering Engine"
    url: "https://docs.flutter.dev/perf/impeller"
---

# Choose Mobile Framework, State, and Storage Architecture

## Decision

Pick the mobile stack by matching team expertise, native OS surface area, and UI rendering needs — never default blindly to one framework across all apps:

| Stack | Default Fit | State & Navigation | Local Storage |
|---|---|---|---|
| **React Native + Expo (CNG)** | TypeScript/React teams shipping native platform views, rapid iteration, EAS builds & OTA JS updates | Zustand / TanStack Query; Expo Router / React Navigation | MMKV (KV), SQLite / WatermelonDB / Drizzle |
| **Flutter (Impeller)** | Brand-bespoke 60/120fps cross-platform UI, custom canvas/charts, single rendering engine parity | Riverpod / BLoC; GoRouter | Drift (SQLite) / SharedPreferences (non-secret) |
| **Native (SwiftUI + Jetpack Compose)** | Deep OS APIs (ARKit, WatchOS/WearOS, CarPlay, BLE/audio/camera pipelines, Widgets, Day-1 OS APIs) or minimum binary size | `@Observable` + `NavigationStack` (iOS); `ViewModel` + `StateFlow` + Navigation Compose (Android) | SwiftData / Core Data (iOS); Room + DataStore (Android) |

## Use When

- **React Native / Expo**: Team already writes TypeScript, shares API/validation contracts with a web codebase, and needs native views with Expo Config Plugins instead of maintaining two native UI trees.
- **Flutter**: Visual parity across iOS and Android matters more than native OS controls, or the product relies on custom animations and GPU-rendered visuals.
- **Native**: Hardware-intensive capture/AR/BLE, strict startup/binary budgets, companion wearable extensions, or platform-exclusive flagship experiences.

## Avoid When

- Avoid hybrid WebView wrappers for gesture-heavy feeds, media editors, or offline-first consumer apps where native scroll physics and lifecycle handling are mandatory.
- Avoid maintaining dual native codebases for simple CRUD/content apps when a single team cannot keep iOS and Android feature parity.
- Avoid global monolithic Redux/BLoC stores for transient screen state or server-cache data already handled by TanStack Query / Riverpod async notifiers.

## Trade-offs

- **Cross-platform velocity vs OS lag**: RN and Flutter ship one feature codebase, but Day-1 OS APIs (Live Activities, Predictive Back nuances, new HealthKit/CameraX capabilities) require native modules or platform channels.
- **Expo CNG vs Bare RN**: Continuous Native Generation (`app.config.ts` + config plugins) keeps upgrades clean and deterministic; ejecting to hand-edited `ios/` and `android/` increases upgrade maintenance.
- **ORM/SQLite vs KV storage**: SQLite/Room/Drift/SwiftData enable indexed queries and transactional outbox queues; KV stores (MMKV/DataStore) are faster for small preferences but break down on relational offline datasets.

## Verification

Document the chosen framework, minimum OS targets (e.g., iOS 16+/Android API 26+), state library, local database, and secure secret store in an ADR before scaffolding; verify the target toolchain builds a signed simulator/emulator debug binary on both platforms.
