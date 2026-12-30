---
title: "Survive OS Process Death and Preserve Navigation State"
summary: "Persist navigation stacks, form drafts, and route IDs across OS background kills using SavedStateHandle, SwiftUI SceneStorage, or React Navigation state persistence."
kind: reference
impact: standard
tags:
  - mobile
  - lifecycle
  - process-death
  - navigation-state
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Android Saving UI States Guide"
    url: "https://developer.android.com/topic/libraries/architecture/saving-states"
  - title: "Android Navigation Architecture Guide"
    url: "https://developer.android.com/guide/navigation"
---

# Survive OS Process Death and Preserve Navigation State

## Guidance

Mobile operating systems aggressively terminate backgrounded app processes to reclaim RAM — then recreate the visible Activity or Scene later with empty in-memory singletons. Apps that assume process continuity crash with null pointers or dump users back onto the home screen mid-checkout.

### What to Persist vs Reconstruct

- **Persist small, serializable route/UI state**: Active tab, navigation stack route IDs, unsaved form drafts, search filters, and scroll anchor IDs. Never dump multi-megabyte API payloads into Android `Bundle`s (triggers `TransactionTooLargeException` above ~500 KB).
- **Re-fetch or reload from local DB**: Pass entity IDs (`orderId: string`) through navigation arguments rather than serialized model objects, then observe the local database/repository on restore.

### Platform Persistence Mechanisms

- **Android**: Use `SavedStateHandle` in `ViewModel` and `rememberSaveable` in Jetpack Compose; store durable domain drafts in Room/DataStore. Test explicitly with Developer Options → *Don't keep activities* or `adb shell am kill <package>` while the app is backgrounded.
- **iOS**: Persist scene route paths via `SceneStorage` / `NavigationPath.CodableRepresentation` and flush unsaved edits when `scenePhase` transitions to `.background`.
- **React Native**: Persist serializable navigation state in MMKV/AsyncStorage via `NavigationContainer`'s `initialState` / `onStateChange` (version-tagged so schema changes discard incompatible persisted routes safely), and guard splash dismissal until hydration finishes.
- **Flutter**: Enable `RestorationMixin` / `restorationScopeId` on `MaterialApp.router` for routes that must survive Android process kill.

### Deep-Link Back-Stack Synthesis & Lifecycle Cleanup

- When opening a deep link into a detail screen (`/orders/99`), construct the synthetic parent stack (`Orders` → `OrderDetail`) so tapping Back lands on the parent list instead of exiting the app.
- Pause camera previews, WebSockets, audio sessions, and timers on background transitions (`AppState`, `Lifecycle.Event.ON_STOP`, `scenePhase == .background`) and re-validate stale server state on foreground resume.
