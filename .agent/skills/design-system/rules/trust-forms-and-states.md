---
title: "Specify Complete Component States, Usable Forms, and Ethical Trust"
summary: "Define all interactive and async states for every component, build accessible forms with visible labels and actionable inline validation, and communicate trust transparently without dark patterns."
kind: reference
impact: standard
tags:
  - design-system
  - forms
  - component-states
  - trust
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "web.dev: Learn Forms"
    url: "https://web.dev/learn/forms"
  - title: "web.dev: Learn Accessibility"
    url: "https://web.dev/learn/accessibility"
---

# Specify Complete Component States, Usable Forms, and Ethical Trust

## Guidance

### Full Component State Matrix (No Happy-Path-Only Specs)

Every interactive primitive and data view must specify visual and semantic treatments across all applicable states:

- **Interactive controls**: `default`, `hover` (pointer only), `focus-visible`, `active`/pressed, `selected`/checked, `disabled` (visually distinct and non-focusable or `aria-disabled` with explanation), `loading` (preserving button width to prevent layout jump).
- **Data containers & views**: `loading` (dimension-matched skeletons), `populated`, `empty` (explains why empty + primary next action), `error` (plain-language cause + Retry CTA), and `offline`/stale indicator where relevant.

### Form Usability & Error Recovery

- **Always use persistent visible `<label>` elements**: Never rely on `placeholder` text as the sole field label — it vanishes the moment the user types and fails contrast defaults.
- **Validate empathetically**: Validate on `blur` or `submit` (not on the first keystroke while the user is still typing an email), clear errors eagerly as the user corrects them, link error messages programmatically via `aria-describedby` + `aria-invalid="true"`, and explain *how to fix* the problem (`"Password must be at least 12 characters"`, not `"Invalid input"`).
- **Use native browser/OS ergonomics**: Set accurate `type`, `inputmode`, and `autocomplete` attributes (`email`, `tel`, `one-time-code`, `cc-number`) so autofill, password managers, and mobile keyboards work effortlessly.
- **Prevent double submission**: Disable or guard submit actions while in-flight and confirm destructive mutations (Delete workspace, Cancel subscription) with explicit naming or Undo snackbars.

### Authentic Trust & Zero Dark Patterns

- Place real trust cues near high-friction steps (pricing, checkout, auth): transparent total pricing with zero surprise fees, clear privacy/cancellation terms, verifiable social proof, and authentic security disclosures.
- **Reject dark patterns**: Never use pre-checked marketing opt-ins, fake countdown timers, hidden cancel paths ("roach motel"), or guilt-tripping opt-out copy ("confirmshaming").
