---
title: "Scope suppressHydrationWarning Strictly to Expected Leaf Diffs"
summary: "Apply suppressHydrationWarning only on single leaf elements whose text legitimately differs between server and browser (such as locale timestamps), never on containers."
kind: code
impact: standard
tags:
  - nextjs
  - ssr
  - hydration
applies_to:
  - node
  - web
last_reviewed: "2026-12-30"
sources:
  - title: "Next.js React Hydration Error Reference"
    url: "https://nextjs.org/docs/messages/react-hydration-error"
---

# Scope suppressHydrationWarning Strictly to Expected Leaf Diffs

Certain values — most commonly timezone-dependent `Date` formatting — legitimately differ between the server's locale and the user's browser. React's `suppressHydrationWarning` silences warnings only one level deep; put it strictly on the specific leaf node rather than wrapping an entire section or hiding structural HTML bugs (such as nested `<p>` or `<a>` tags).

## Incorrect

```tsx
// Unsuppressed locale timestamp emits a hydration mismatch warning in every non-UTC browser
export function EventTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{new Date(iso).toLocaleString()}</time>
}

// Equally bad: putting suppressHydrationWarning on a large container hides real DOM bugs
```

## Correct

```tsx
export function EventTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleString()}
    </time>
  )
}
```

- Prefer passing an explicit `timeZone` (for example, `'UTC'` or a user-selected timezone from cookies) when server and client output should match identically without suppression.
- Never use `suppressHydrationWarning` to mask invalid HTML nesting, browser-only branching (`typeof window !== 'undefined'`), or `Math.random()` inside render.

## Verification

Load the route in a browser configured to a timezone different from the server (e.g., `TZ=UTC` server vs local browser) and verify no React hydration error appears while `<time>` shows the localized string.
