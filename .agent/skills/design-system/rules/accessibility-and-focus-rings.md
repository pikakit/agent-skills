---
title: "Enforce Keyboard Focus Rings, Semantic Landmarks, and ux-audit"
summary: "Preserve >=3:1 :focus-visible outlines, prefer native semantic HTML over ARIA, label icon-only buttons, trap/restore modal focus, and run ux-audit alongside rendered accessibility checks."
kind: reference
impact: critical
tags:
  - design-system
  - accessibility
  - wcag
  - focus-visible
  - keyboard
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "W3C WCAG 2.2 Quick Reference"
    url: "https://www.w3.org/WAI/WCAG22/quickref/"
  - title: "W3C WCAG 2.2: Focus Appearance"
    url: "https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html"
  - title: "MDN: :focus-visible CSS Pseudo-Class"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible"
  - title: "web.dev: Learn Accessibility — Focus"
    url: "https://web.dev/learn/accessibility/focus"
---

# Enforce Keyboard Focus Rings, Semantic Landmarks, and ux-audit

## Guidance

Accessibility is a structural design-system contract baked into every primitive — not a QA patch at the end of a sprint.

### Visible Focus Indicators (WCAG 2.2 Non-Negotiable)

- **NEVER strip focus rings globally (`outline: none` / `outline: 0`)** without providing an unmistakable `:focus-visible` replacement meeting **≥ 3:1 contrast** and **≥ 2px thickness/offset**.
- Use `:focus-visible` so keyboard and assistive-tech users always see a crisp focus ring while mouse clicks stay clean. Ensure sticky headers or fixed footers never obscure the focused element (`scroll-margin-top` / WCAG 2.2 Focus Not Obscured).

```css
:where(a, button, input, select, textarea, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--color-focus-ring);
  outline-offset: 2px;
}
```

### Semantic HTML, Landmarks & Accessible Names

- **Native elements before ARIA**: Use `<button>` for actions, `<a href>` for navigation, `<dialog>` / proper ARIA dialog roles for modals, and semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`, single `<h1>` with sequential heading levels). Never ship `<div onClick>` interactive controls.
- **Label every icon-only control**: Every icon button (`<button><TrashIcon /></button>`) requires an explicit `aria-label` (or visually hidden text) and `aria-hidden="true"` on the decorative SVG.
- **Skip link & modal focus management**: Provide a visually hidden-until-focused `"Skip to main content"` link at document start. Opening a modal must move focus inside, trap Tab cycling while open, close on `Escape`, and restore focus to the triggering element on close.
- **Live feedback**: Announce toast/validation errors politely via `role="status"` (`aria-live="polite"`) or urgent alerts via `role="alert"`.

### Automated + Rendered Verification

- Run `node --import tsx .agent/skills/design-system/scripts/ux_audit.ts [targetDir]` to catch static token, focus-outline, and template issues early.
- Static checks cannot prove WCAG compliance alone: verify full keyboard-only traversal (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, arrow keys), rendered contrast ratios in DevTools/axe, and 200% browser zoom on live builds.
