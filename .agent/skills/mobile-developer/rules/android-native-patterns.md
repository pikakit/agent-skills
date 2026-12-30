---
title: "Apply Modern Native Android Patterns (Compose, ViewModel, Room)"
summary: "Architect native Android apps with unidirectional data flow, Compose state hoisting, collectAsStateWithLifecycle(), Room/WorkManager, edge-to-edge insets, and R8 keep rules."
kind: reference
impact: standard
tags:
  - mobile
  - android
  - jetpack-compose
  - kotlin
applies_to:
  - android
last_reviewed: "2026-12-30"
sources:
  - title: "Jetpack Compose Architecture Guide"
    url: "https://developer.android.com/develop/ui/compose/architecture"
  - title: "State and Jetpack Compose"
    url: "https://developer.android.com/develop/ui/compose/state"
  - title: "Android App Architecture Guide"
    url: "https://developer.android.com/topic/architecture"
---

# Apply Modern Native Android Patterns (Compose, ViewModel, Room)

## Guidance

### Unidirectional Data Flow (UDF) & Lifecycle-Safe Collection

- Expose immutable `StateFlow<UiState>` from `ViewModel` and send user actions up via event lambdas (`onSubmit`, `onRetry`). Never pass `ViewModel` instances deep into reusable leaf composables — hoist state so leaf composables remain pure and previewable.
- Always collect flows in Compose with **`collectAsStateWithLifecycle()`** (not `collectAsState()`), so upstream producers stop automatically when the app moves to the background.
- Keep `Modifier` as the first optional parameter (`modifier: Modifier = Modifier`) on every custom composable and apply it to the root layout element. Remember modifier order is semantically significant (`padding` before `clickable` shrinks the touch target; put `clickable` before visual padding or use `minimumInteractiveComponentSize()`).

### Persistence, Coroutines & Structured Errors

- Use **Room** (with `Flow` queries) for structured local data, **DataStore** for typed preferences, and **WorkManager** for deferrable guaranteed background sync.
- Run blocking disk/network calls on `Dispatchers.IO` inside `viewModelScope` or repository scopes; never use `GlobalScope`. Catch `CancellationException` cleanly (always rethrow it in structured concurrency).
- Model domain failures with Kotlin `sealed interface` / `sealed class` results (`Success`, `NetworkError`, `ValidationError`) rather than throwing unchecked exceptions across layers.

### Edge-to-Edge, Back Handling & Release Shrinking

- Enable edge-to-edge (`enableEdgeToEdge()`) and respect `WindowInsets.safeDrawing` / `Scaffold` `innerPadding` so content never sits under status bars, cutouts, or gesture nav bars.
- Support Android 14+ **Predictive Back** via `PredictiveBackHandler` / standard Navigation Compose back stack instead of intercepting `onBackPressed()` destructively.
- Enable **R8** minification (`isMinifyEnabled = true`, `isShrinkResources = true`) on release builds and verify serialization models (`@Serializable`, Retrofit/Moshi/Gson DTOs, JNI reflection targets) have explicit ProGuard/R8 keep rules tested on a release APK/AAB before shipping.
