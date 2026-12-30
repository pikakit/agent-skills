---
title: "Preserve Hidden Subtree State with React 19.2+ Activity"
summary: "On React 19.2+ / Next.js 16+, use <Activity mode='visible' | 'hidden'> to preserve DOM and client state across frequent tab or panel toggles without unmounting."
kind: reference
impact: standard
tags:
  - nextjs
  - react-19
  - activity
  - rendering
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "React <Activity> Component Reference"
    url: "https://react.dev/reference/react/Activity"
---

# Preserve Hidden Subtree State with React 19.2+ Activity

## Guidance

**Version Requirement: React 19.2+ (bundled with Next.js 16+).** Do not import `Activity` in projects pinned to React 18 or React 19.0/19.1; verify `react` in `package.json` first.

Use `<Activity>` in Client Components when users toggle frequently between stateful views (filter drawers, multi-tab editors, side panels) and unmounting would discard form inputs, scroll position, or expensive client initialization.

```tsx
'use client'
import { Activity } from 'react'

export function InspectorDrawer({ isOpen }: { isOpen: boolean }) {
  return (
    <Activity mode={isOpen ? 'visible' : 'hidden'}>
      <FilterPanel />
    </Activity>
  )
}
```

### Key Runtime Semantics

- **`mode="hidden"`**: React hides the children visually (`display: none`), cleans up their Effects so background subscriptions/timers do not keep firing, and defers low-priority updates while preserving React state and DOM nodes.
- **`mode="visible"`**: React restores visibility and re-mounts Effects immediately with previous state intact.
- **Avoid for media/side-effect leaks**: Ensure video/audio playback or imperative canvas loops pause inside Effect cleanup functions so hidden `<Activity>` subtrees stay silent.
- **Avoid for large never-revisited routes**: Standard conditional rendering (unmounting) is still better when freeing memory matters more than preserving state.
