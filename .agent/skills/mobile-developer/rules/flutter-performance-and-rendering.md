---
title: "Flutter Impeller Rendering, Const Discipline, and State Architecture"
summary: "Build 60/120fps Flutter apps with Impeller, const widget subtrees, scoped Riverpod selectors, ListView.builder, Dart 3 sealed models, and strict controller disposal."
kind: reference
impact: standard
tags:
  - mobile
  - flutter
  - dart
  - impeller
  - performance
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Flutter Performance Best Practices"
    url: "https://docs.flutter.dev/perf/best-practices"
  - title: "Flutter Impeller Rendering Engine"
    url: "https://docs.flutter.dev/perf/impeller"
---

# Flutter Impeller Rendering, Const Discipline, and State Architecture

## Guidance

### Rendering & Rebuild Isolation

- **Impeller by default**: Precompiles shaders at build time to eliminate first-run shader-compilation jank on iOS and modern Android. Avoid excessive `saveLayer()` triggers (unnecessary `Opacity` widgets wrapping complex subtrees, large `BackdropFilter` blurs inside scrolling lists); prefer `AnimatedOpacity` or translucent `Color` values.
- **`const` everywhere possible**: Mark immutable widgets and subtrees `const` so Flutter short-circuits element diffing during parent rebuilds. Break large `build()` methods into small `StatelessWidget` classes rather than helper methods (`Widget _buildHeader()`) that rebuild monolithically.
- **Scoped state observation**: Avoid calling `setState()` at screen root for local interactions. With Riverpod/Provider, narrow subscriptions with `.select(...)` so only widgets depending on the changed field rebuild.
- **`RepaintBoundary`**: Isolate rapidly animating widgets (charts, tickers, video overlays) so their repaints do not invalidate static sibling layers.

### Lists, Images & Dart 3 Patterns

- Always use `ListView.builder` / `SliverList.builder` (never `Column` inside `SingleChildScrollView` for dynamic data). Supply `itemExtent` or `prototypeItem` when row heights are uniform.
- Size decoded images to display dimensions (`cacheWidth` / `cacheHeight` or `cached_network_image` with `memCacheWidth`) so 4K photos do not blow GPU texture memory.
- Model UI and network states with Dart 3 `sealed class` hierarchies and exhaustive `switch` expressions (`Loading`, `Data`, `Error`) instead of nullable boolean flag bags.
- Use `GoRouter` for declarative navigation with full deep-link and web/mobile URL parity.

### Lifecycle & Resource Disposal

- Always release `AnimationController`, `TextEditingController`, `ScrollController`, `FocusNode`, `StreamSubscription`, and `Timer` inside `State.dispose()` (or use Riverpod `ref.onDispose()`).
- Offload heavy JSON parsing, crypto, or image transforms off the UI isolate with `Isolate.run(...)` so 16.6ms (60Hz) / 8.3ms (120Hz) frame budgets stay clear.
