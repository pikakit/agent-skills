---
title: "Apply Modern Native iOS Patterns (SwiftUI, @Observable, SwiftData)"
summary: "Build native iOS apps with SwiftUI @Observable (iOS 17+), NavigationStack, structured Swift concurrency (@MainActor and .task cancellation), SwiftData, and safe Keychain flags."
kind: reference
impact: standard
tags:
  - mobile
  - ios
  - swiftui
  - swift
applies_to:
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Managing Model Data in Your SwiftUI App"
    url: "https://developer.apple.com/documentation/swiftui/managing-model-data-in-your-app"
  - title: "Apple SwiftData Documentation"
    url: "https://developer.apple.com/documentation/swiftdata"
  - title: "Apple Keychain Services Documentation"
    url: "https://developer.apple.com/documentation/security/keychain-services"
---

# Apply Modern Native iOS Patterns (SwiftUI, @Observable, SwiftData)

## Guidance

### State Management & Navigation

- **Prefer `@Observable` (iOS 17+)**: Replaces `ObservableObject` / `@Published` with property-level tracking so views only re-evaluate when accessed properties mutate. Own reference models in views with `@State`, pass bindings via `@Bindable`, and inject shared services via `.environment(...)`. (If supporting iOS 16, keep `@StateObject` for ownership and `@ObservedObject` for injected references.)
- **Use `NavigationStack` + `NavigationPath` (iOS 16+)**: Prefer value-based `navigationDestination(for:)` over deprecated `NavigationView` so deep links and state restoration manipulate the path declaratively.
- **Lazy containers for long collections**: Use `List` or `LazyVStack` / `LazyVGrid` with stable `Identifiable` IDs — never `VStack` inside `ScrollView` for unbounded feeds.

### Structured Concurrency & Memory Safety

- Attach async view work to SwiftUI's `.task` / `.task(id:)` modifier rather than unstructured `Task { ... }` inside `onAppear`; SwiftUI automatically cancels `.task` when the view disappears or `id` changes.
- Isolate UI models and view-updating classes with `@MainActor`, and verify `Sendable` conformance across actor boundaries to eliminate data races under Swift 6 concurrency checking.
- Capture `[weak self]` in escaping closures, Combine sinks, and notification observers to avoid retain cycles.

### Persistence, Offline & Platform Hygiene

- Use **SwiftData** (iOS 17+) or **Core Data** for structured offline graphs, `NWPathMonitor` for reactive reachability, and `BGTaskScheduler` for background sync. Never store tokens or secrets in `UserDefaults` — use Keychain with `ThisDeviceOnly` accessibility attributes.
- Model recoverable failures with typed `enum AppError: LocalizedError` (network, auth, decoding, storage) so user-facing recovery copy and telemetry stay deterministic.
- Honor Dynamic Type (avoid fixed `.frame(height:)` around multiline text), Safe Areas, and `accessibilityLabel`/`accessibilityHint` on icon-only controls from day one.
