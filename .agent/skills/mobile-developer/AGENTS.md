# Mobile Developer Agent Rules

> Generated from 14 source rules for mobile-developer v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | decision | [Choose Mobile Framework, State, and Storage Architecture](rules/framework-and-architecture-decisions.md) | Select between React Native/Expo CNG, Flutter (Impeller), or Native SwiftUI/Compose based on team skills, OS API depth, rendering budget, and offline needs. |
| high | reference | [Reject High-Impact Mobile Engineering Anti-Patterns](rules/mobile-anti-patterns.md) | Block critical mobile failure modes in review: unvirtualized lists, plaintext token storage, JS-thread animations, hardcoded secrets, debug console logging, and ignored lifecycle/offline states. |
| critical | reference | [Enforce Hardware-Backed Mobile Secrets, Auth, and OWASP MASVS](rules/mobile-auth-and-security.md) | Store tokens exclusively in iOS Keychain or Android Keystore-backed storage, use OAuth2 PKCE with biometric gates and device attestation, and never embed API secrets in binaries. |
| high | reference | [Design Offline-First Storage, Sync Queues, and Mobile APIs](rules/offline-sync-and-storage.md) | Read from a local source of truth, queue mutations in an idempotent persistent outbox with explicit conflict resolution, use cursor pagination, and support version gating. |
| high | reference | [React Native New Architecture, Expo CNG, and 60/120fps Lists](rules/react-native-performance-and-new-arch.md) | Default to RN New Architecture (Fabric/JSI/TurboModules) and Expo CNG, virtualize long lists with FlashList/FlatList + memoized rows, and run animations on the UI thread. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Apply Modern Native Android Patterns (Compose, ViewModel, Room)](rules/android-native-patterns.md) | Architect native Android apps with unidirectional data flow, Compose state hoisting, collectAsStateWithLifecycle(), Room/WorkManager, edge-to-edge insets, and R8 keep rules. |
| standard | process | [Automate App Signing, Privacy Compliance, and Store Releases](rules/app-release-and-signing.md) | Configure reproducible EAS/Fastlane signing (App Store Connect & Play App Signing AAB), declare privacy manifests and Data Safety disclosures, enforce store metadata limits, and ship via staged rollou |
| standard | reference | [Flutter Impeller Rendering, Const Discipline, and State Architecture](rules/flutter-performance-and-rendering.md) | Build 60/120fps Flutter apps with Impeller, const widget subtrees, scoped Riverpod selectors, ListView.builder, Dart 3 sealed models, and strict controller disposal. |
| standard | reference | [Apply Modern Native iOS Patterns (SwiftUI, @Observable, SwiftData)](rules/ios-native-patterns.md) | Build native iOS apps with SwiftUI @Observable (iOS 17+), NavigationStack, structured Swift concurrency (@MainActor and .task cancellation), SwiftData, and safe Keychain flags. |
| standard | reference | [Optimize Mobile Memory, Battery, and Cold Startup](rules/memory-battery-and-startup.md) | Protect cold startup budgets, downsample decoded images, eliminate retained listeners, coalesce background radio work, and use OS-managed background schedulers. |
| standard | process | [Triage Mobile Crashes, Native Logs, and Performance Regressions](rules/mobile-debugging-and-profiling.md) | Separate JS/Dart exceptions from native OS crashes, inspect device logs and profilers (DevTools, Instruments, Android Profiler, adb logcat), and resolve common iOS/Android build traps. |
| standard | process | [Execute a Layered Mobile Testing Strategy](rules/mobile-testing-strategy.md) | Balance fast unit/component tests (Jest/RNTL, flutter_test, XCTest, JUnit) with real-device native E2E flows (Maestro, Detox, XCUITest, Espresso), offline simulations, and accessibility scans. |
| standard | reference | [Survive OS Process Death and Preserve Navigation State](rules/navigation-state-and-lifecycle.md) | Persist navigation stacks, form drafts, and route IDs across OS background kills using SavedStateHandle, SwiftUI SceneStorage, or React Navigation state persistence. |
| standard | reference | [Implement Push Notifications, Universal Links, and App Links](rules/push-notifications-and-deep-links.md) | Configure APNs/FCM with Android Notification Channels, data vs notification payload discipline, verified HTTPS Universal Links (AASA) and App Links (assetlinks.json), and device CLI testing. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
