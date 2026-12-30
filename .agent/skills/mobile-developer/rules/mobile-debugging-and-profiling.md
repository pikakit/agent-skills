---
title: "Triage Mobile Crashes, Native Logs, and Performance Regressions"
summary: "Separate JS/Dart exceptions from native OS crashes, inspect device logs and profilers (DevTools, Instruments, Android Profiler, adb logcat), and resolve common iOS/Android build traps."
kind: process
impact: standard
tags:
  - mobile
  - debugging
  - profiling
  - crash-triage
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "React Native Debugging Guide"
    url: "https://reactnative.dev/docs/debugging"
  - title: "Flutter DevTools Overview"
    url: "https://docs.flutter.dev/tools/devtools/overview"
  - title: "Android Studio Debug Guide"
    url: "https://developer.android.com/studio/debug"
  - title: "Apple Diagnosing Issues Using Crash Reports and Device Logs"
    url: "https://developer.apple.com/documentation/xcode/diagnosing-issues-using-crash-reports-and-device-logs"
---

# Triage Mobile Crashes, Native Logs, and Performance Regressions

## Preconditions

- Reproduce the defect on a known OS version, device model, and build variant (`debug` vs `release` — R8/Hermes/Impeller bugs often appear only in release builds).
- Ensure symbolication artifacts (iOS `.dSYM`, Android ProGuard/R8 `mapping.txt`, Hermes/JS source maps) match the failing binary build number.

## Procedure

1. **Classify the Crash Layer Immediately**:
   - **Red Screen / LogBox / Dart Exception**: Managed JS/Dart layer error — inspect stack trace in **React Native DevTools** (RN 0.76+) or **Flutter DevTools**.
   - **Instant Crash to Home Screen**: Native crash (Swift/Obj-C/Kotlin/C++/JNI/OOM/missing permission plist entry) — JS/Dart logs will be silent; pull native logs immediately:
     - Android: `adb logcat *:E` or `adb logcat --pid=$(adb shell pidof -s <package>)`
     - iOS: Xcode Devices & Simulators → Open Console / View Device Logs, or `xcrun simctl spawn booted log stream --predicate 'process == "<AppName>"'`
2. **Profile Before Optimizing ("UI Feels Laggy")**:
   - Measure frame build/raster times in **Profile/Release mode** (never debug mode!) using Xcode Instruments (Time Profiler, Allocations, Core Animation FPS), Android Studio Profiler (CPU, Memory, Jank), or Flutter DevTools Performance Timeline.
   - Check JS thread vs UI thread stalls (RN), excessive widget rebuilds / `saveLayer` passes (Flutter), or main-thread disk/JSON I/O (native).
3. **Resolve Common Platform Build & Network Traps**:
   - **Android Emulator `localhost`**: Use `10.0.2.2` (not `127.0.0.1`) or run `adb reverse tcp:3000 tcp:3000`.
   - **Android Gradle / R8 failures**: Verify `JAVA_HOME` (JDK 17), check `./gradlew app:dependencies` for duplicate classes, and test release R8 keep rules.
   - **iOS CocoaPods / Signing / Entitlements**: Verify Team ID, Bundle ID, and `.entitlements`; clean stale caches with `cd ios && pod deintegrate && pod install` (RN/Flutter) and Xcode *Clean Build Folder*.
   - **Network inspection**: Use Charles/Proxyman or DevTools Network inspector (install dev trust cert on simulator/emulator; never ship debug trust config in release).

## Rollback

Revert temporary debug logging, local proxy trust exemptions, or diagnostic flags immediately after capturing the root cause so no debug artifacts leak into release builds.

## Exit Gate

Root cause is confirmed from symbolicated logs or profiler traces, the fix is verified on a release/profile build on affected platform(s), and regression coverage prevents recurrence.
