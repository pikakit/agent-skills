---
title: "Optimize Mobile Memory, Battery, and Cold Startup"
summary: "Protect cold startup budgets, downsample decoded images, eliminate retained listeners, coalesce background radio work, and use OS-managed background schedulers."
kind: reference
impact: standard
tags:
  - mobile
  - performance
  - memory
  - battery
  - startup
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Android App Startup Time Optimization"
    url: "https://developer.android.com/topic/performance/vitals/launch-time"
  - title: "Android Memory Management Overview"
    url: "https://developer.android.com/topic/performance/memory-overview"
  - title: "Optimize Android Battery Use for Background Work"
    url: "https://developer.android.com/develop/background-work/background-tasks/optimize-battery"
---

# Optimize Mobile Memory, Battery, and Cold Startup

## Guidance

Mobile hardware is thermally and power-constrained; desktop habits (eager SDK initialization, polling timers, uncompressed bitmaps) cause OS watchdogs (`OOMKiller`, ANR) to terminate the app.

### Cold Startup Budget

- Target **< 1.5s cold start** on mid-tier hardware (Android Vitals flags cold starts ≥ 5s).
- Defer non-critical SDK initialization (analytics, crash enrichers, feature-flag refreshes, push token sync) until after the first interactive frame renders.
- Render cached local state or a structured skeleton immediately instead of blocking launch on a remote network round trip.

### Memory & Image Hygiene

- **Downsample bitmaps to rendered dimensions**: A 4000×3000 JPEG takes ~48 MB decoded in RGBA RAM even when displayed in a 100×100 thumbnail. Use native image pipelines (`Coil`/`Glide`, `Kingfisher`/`Nuke`, `expo-image`, Flutter `cacheWidth`/`cacheHeight`) with bounded disk/memory caches.
- **Hunt common leak sources**: Uncancelled event listeners, timers/intervals, `StreamSubscription`s, strong reference cycles in Swift closures (use `[weak self]`), static references to Android `Activity`/`Context` (use `applicationContext`), and retained navigation screens.
- Profile on real mid-tier physical devices — desktop simulators hide memory pressure and thermal throttling.

### Battery, Radio & Background Discipline

- **Never poll in tight loops**: Cellular radios stay in high-power state for seconds after each packet. Batch telemetry, coalesce sync calls, and use push/WebSockets (while foregrounded) instead of 5-second `setInterval` polling.
- **Use OS-managed background schedulers**: Android `WorkManager` (respects Doze & App Standby with network/battery constraints) and iOS `BGTaskScheduler` (`BGAppRefreshTask` / `BGProcessingTask`). Never hold wake locks or continuous high-accuracy GPS (`kCLLocationAccuracyBest` / `PRIORITY_HIGH_ACCURACY`) when coarse/significant-change location suffices.
- **OLED power awareness**: True dark surfaces draw substantially less OLED power; avoid unnecessary continuous screen wake-locks and high-frequency animations on idle screens.
