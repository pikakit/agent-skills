---
name: mobile-developer
description: "Production mobile engineering guidance for native iOS, native Android, React Native, and Flutter. Use for implementation, lifecycle, deep links, notifications, testing, and release readiness. Do not use for design-only requests."
metadata:
  id: mobile-developer
  schema_version: "2.0.0"
  type: knowledge
  category: mobile
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["mobile application","React Native","Flutter","SwiftUI","Jetpack Compose"]
  negative_triggers: ["design-only mobile mockup","responsive website","backend-only API"]
  coordinates_with: [mobile-design, security-scanner, test-architect, cicd-pipeline]
  capabilities: ["choose a mobile implementation path","review lifecycle and platform integration","plan test and release gates"]
  platforms: [android, ios]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Mobile Developer

Engineer resilient iOS, Android, React Native, and Flutter apps with 60/120fps rendering, offline-first storage, hardware-backed secrets, verified deep linking, and automated release gates.

## Core Engineering Decisions

1. **Stack Selection**: **React Native + Expo CNG** (New Architecture Fabric/JSI/TurboModules) for TypeScript teams shipping native views; **Flutter** (Impeller) for bespoke 60/120fps cross-platform UI; **Native (SwiftUI / Jetpack Compose)** for deep OS APIs (ARKit, WatchOS/WearOS, BLE/audio/camera, Day-1 APIs) or minimal binary footprint.
2. **60/120fps Render & Resource Discipline**: Virtualize all long lists (`FlashList`/`FlatList` + stable `keyExtractor` + `React.memo`, Flutter `ListView.builder` + `const` widgets, native `LazyVStack`/`LazyColumn`). Drive animations off the JS/main thread (Reanimated worklets / `useNativeDriver: true`, Impeller), downsample images, strip `console.log` in release builds, and respect cold-start and battery budgets.
3. **Offline, Deep Links & Hardware Security**: Persist locally (SQLite/Drift/Room/SwiftData) with an idempotent outbox queue, explicit conflict resolution, and OS process-death recovery. Plan verified Universal Links (`apple-app-site-association`), Android App Links (`assetlinks.json`), and APNs/FCM Notification Channels from day one. Store tokens ONLY in `Keychain` / Android Keystore (`EncryptedSharedPreferences`) / `expo-secure-store` / `flutter_secure_storage` — NEVER `AsyncStorage` or `UserDefaults`.

## Workflow

1. Detect framework, minimum OS versions, signing setup, and toolchains — never scaffold over an existing repo.
2. Define state, offline storage, sync conflict, navigation/process-death, deep-link, and native-module boundaries.
3. Implement virtualized lists, off-thread animations, hardware-backed auth/storage, and lifecycle cleanup.
4. Verify across iOS and Android (unit, widget/component, real-device E2E, release-mode profiling, signing/privacy gates).

## LLM Red Flags

- `ScrollView` for long feeds, array `index` keys, or unmemoized inline `renderItem` closures.
- Saving JWTs/tokens in `AsyncStorage`, `UserDefaults`, or plaintext `SharedPreferences`, or embedding API secrets in bundles.
- JS-thread animations (`useNativeDriver: false`), missing Flutter `const` / `dispose()`, or shipping `console.log` in release builds.
- Deferring offline handling, process death, or Universal/App Links until post-launch; claiming store readiness without configured signing or privacy manifests.

## Resource Map (14 Rules)

Load only the vertical matching the active stack; compiled summary in [AGENTS.md](AGENTS.md).

| Domain (Count) | Rules |
|---|---|
| **Architecture & Frameworks (4)** | [framework-and-architecture-decisions](rules/framework-and-architecture-decisions.md), [react-native-performance-and-new-arch](rules/react-native-performance-and-new-arch.md), [flutter-performance-and-rendering](rules/flutter-performance-and-rendering.md), [mobile-anti-patterns](rules/mobile-anti-patterns.md) |
| **Native Platforms (2)** | [android-native-patterns](rules/android-native-patterns.md), [ios-native-patterns](rules/ios-native-patterns.md) |
| **Offline, Lifecycle & Perf (3)** | [offline-sync-and-storage](rules/offline-sync-and-storage.md), [navigation-state-and-lifecycle](rules/navigation-state-and-lifecycle.md), [memory-battery-and-startup](rules/memory-battery-and-startup.md) |
| **Security, Push & Links (2)** | [mobile-auth-and-security](rules/mobile-auth-and-security.md), [push-notifications-and-deep-links](rules/push-notifications-and-deep-links.md) |
| **QA, Debug & Release (3)** | [mobile-testing-strategy](rules/mobile-testing-strategy.md), [mobile-debugging-and-profiling](rules/mobile-debugging-and-profiling.md), [app-release-and-signing](rules/app-release-and-signing.md) |

## Boundaries

- Route UX/interaction/HIG/Material design specs to `mobile-design`, deep security audits to `security-scanner`, broad test architecture to `test-architect`, and CI/CD infrastructure to `cicd-pipeline`.
