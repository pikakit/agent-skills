---
title: "Reject High-Impact Mobile Engineering Anti-Patterns"
summary: "Block critical mobile failure modes in review: unvirtualized lists, plaintext token storage, JS-thread animations, hardcoded secrets, debug console logging, and ignored lifecycle/offline states."
kind: reference
impact: high
tags:
  - mobile
  - anti-patterns
  - code-review
  - quality
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Android Core App Quality Guidelines"
    url: "https://developer.android.com/docs/quality-guidelines/core-app-quality"
  - title: "React Native Performance Overview"
    url: "https://reactnative.dev/docs/performance"
  - title: "Flutter Performance Best Practices"
    url: "https://docs.flutter.dev/perf/best-practices"
---

# Reject High-Impact Mobile Engineering Anti-Patterns

## Guidance

Treat every anti-pattern below as a review blocker before merging mobile code.

### Performance & Rendering Blockers

| Reject | Why It Fails on Devices | Require Instead |
|---|---|---|
| `ScrollView` / `Column` for dynamic lists | Mounts every row at once → OOM and dropped frames | `FlatList`/`FlashList`, `ListView.builder`, `LazyColumn`, `LazyVStack` |
| Array `index` as list key or inline `renderItem` | Destroys row recycling and causes state/animation corruption | Stable entity ID (`keyExtractor`) + `React.memo` / `const` widgets |
| JS-thread layout animations (`useNativeDriver: false`) | Drops frames whenever JS/bridge is busy | Reanimated worklets / `useNativeDriver: true` / Impeller GPU transforms |
| Shipping `console.log` in RN release builds | Synchronous logging blocks the JS thread | Strip via Babel plugin in production builds |
| Root-level `setState()` or monolithic context updates | Rebuilds the entire screen on tiny input changes | Scoped state selectors (Riverpod `.select`, Zustand selectors, `@Observable`) |
| Loading full-resolution photos into thumbnails | Decoded RGBA bitmaps exhaust RAM rapidly | Downsample (`cacheWidth`, `Coil`/`Kingfisher`, `expo-image`) |

### Security & Storage Blockers

| Reject | Why It Fails | Require Instead |
|---|---|---|
| Tokens in `AsyncStorage`, `UserDefaults`, or plaintext `SharedPreferences` | Readable on rooted/jailbroken devices or backups | Keychain, Android Keystore (`EncryptedSharedPreferences`), `expo-secure-store`, `flutter_secure_storage` |
| Hardcoded API secrets in app binary / JS bundle | Extracted in minutes with `jadx` / `strings` | Backend token broker / short-lived scoped tokens |
| Third-party OAuth inside embedded `WebView` | Rejected by providers, vulnerable to phishing, breaks passkeys | `ASWebAuthenticationSession` / Chrome Custom Tabs + PKCE |
| Ignoring `android:allowBackup` on sensitive data | Cloud backups copy private tokens/DBs | Explicit `dataExtractionRules` or `allowBackup="false"` |

### Lifecycle & Architecture Blockers

- **Ignoring offline / flaky networks**: Never assume every tap succeeds with 200 OK; render cached state, queue mutations durably, and surface retry states.
- **Ignoring OS process death**: Never rely exclusively on in-memory singletons for multi-step flows or navigation params.
- **Deferring deep links and push channels until post-launch**: Retrofit URL routing and Android Notification Channels break installed clients.
- **Measuring performance in Debug mode**: Debug builds run unoptimized interpreters/checks; always benchmark in Release/Profile mode on physical devices.
