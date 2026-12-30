---
title: "React Native New Architecture, Expo CNG, and 60/120fps Lists"
summary: "Default to RN New Architecture (Fabric/JSI/TurboModules) and Expo CNG, virtualize long lists with FlashList/FlatList + memoized rows, and run animations on the UI thread."
kind: reference
impact: high
tags:
  - mobile
  - react-native
  - expo
  - performance
  - new-architecture
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "React Native New Architecture Overview"
    url: "https://reactnative.dev/architecture/landing-page"
  - title: "React Native Performance Overview"
    url: "https://reactnative.dev/docs/performance"
  - title: "Optimizing FlatList Configuration"
    url: "https://reactnative.dev/docs/optimizing-flatlist-configuration"
---

# React Native New Architecture, Expo CNG, and 60/120fps Lists

## Guidance

### New Architecture & Expo CNG Defaults

- **New Architecture (Fabric + TurboModules + JSI)**: Enabled by default since RN 0.76. Replaces the async JSON bridge with synchronous JSI bindings, lazy-loaded TurboModules, concurrent Fabric rendering, and TypeScript-generated Codegen specs. Verify third-party native modules support New Architecture before adopting them.
- **Expo Continuous Native Generation (CNG)**: Prefer Expo managed workflow with Config Plugins (`app.config.ts`) and custom Dev Clients over manually patching `ios/` and `android/` folders. Keep native project generation reproducible via `npx expo prebuild`.

### List Virtualization (No `ScrollView` for Feeds)

Never render unbounded collections with `ScrollView` + `.map()`; it mounts every item up front and causes OOM crashes.

```tsx
const FeedRow = React.memo(function FeedRow({ item, onOpen }: RowProps) {
  return <Pressable onPress={() => onOpen(item.id)}><Text>{item.title}</Text></Pressable>
})

export function FeedList({ items, onOpen }: ListProps) {
  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) => <FeedRow item={item} onOpen={onOpen} />,
    [onOpen],
  )
  const keyExtractor = useCallback((item: FeedItem) => item.id, [])

  return (
    <FlatList
      data={items}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      removeClippedSubviews
      maxToRenderPerBatch={10}
      windowSize={5}
      // Provide getItemLayout when row height is constant to avoid async measurement jank
    />
  )
}
```

- Prefer `@shopify/flash-list` (cell recycling, supply `estimatedItemSize`) for complex media feeds where `FlatList` blanking appears during fast flings.
- Never use array `index` as a key and never recreate inline `renderItem` or style objects on every render.

### UI-Thread Animations & Release Hygiene

- Drive animations on the native UI thread with `react-native-reanimated` worklets (transform/opacity) or `Animated` with `useNativeDriver: true`. Never animate `width`, `height`, `top`, or `left` across the JS thread on every frame.
- Strip `console.log` in production builds (`babel-plugin-transform-remove-console`); heavy synchronous logging stalls the JS thread and drops frames.
- Cancel subscriptions (`AppState`, `NetInfo`, `Linking`, timers, animation loops) inside `useEffect` cleanup functions to prevent retained screen closures.
