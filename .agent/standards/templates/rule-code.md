---
title: Concrete Code Rule Title
summary: One-sentence imperative requirement explaining what to enforce in code and the exact failure mode it prevents.
kind: code
impact: high
tags: [domain-tag, pattern-tag]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: MDN Web Docs — Web APIs
    url: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
---

# Concrete Code Rule Title

## Incorrect

Explain the exact failure mode (race condition, drift, leak, injection, or crash) before showing minimal broken code.

```ts
// Anti-pattern: explain why this breaks in production.
export function unsafeExample(input: unknown): string {
  return String(input);
}
```

## Correct

Explain the invariant enforced by the replacement pattern and show a drop-in, typed implementation.

```ts
// Correct: enforce explicit validation and bounded behavior.
export function safeExample(input: unknown): string {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new TypeError('Expected a non-empty string input');
  }
  return input.trim();
}
```

## Verification

State the exact unit test, static check, or runtime measurement proving the incorrect path is rejected and the correct path holds under edge cases.
