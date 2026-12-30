---
title: ARIA Snapshot Format
kind: reference
impact: standard
tags: [aria, accessibility, snapshot, selectors]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Chrome DevTools Accessibility Reference
    url: https://developer.chrome.com/docs/devtools/accessibility/reference
---

# ARIA Snapshot Format

## Scope

Apply to reading YAML accessibility trees and targeting elements by semantic role, accessible name, and snapshot reference IDs during browser inspection.

## Guidance

### Snapshot Format

```yaml
- banner:
  - link "Hacker News" [ref=e1]
    /url: https://news.ycombinator.com
  - navigation:
    - link "new" [ref=e2]
    - link "past" [ref=e3]
- main:
  - list:
    - listitem:
      - link "Show HN: My project" [ref=e8]
      - text: "128 points by user 3 hours ago"
- contentinfo:
  - link "Guidelines" [ref=e20]
```

### Notation

| Notation | Meaning |
|----------|---------|
| `[ref=eN]` | Snapshot handle/UID for semantic interaction (re-capture after DOM mutation) |
| `[checked]` | Checkbox or radio selected |
| `[disabled]` | Control inactive |
| `[expanded]` | Accordion, disclosure, or menu open |
| `/url:` | Link destination |
| `/placeholder:` | Input placeholder |
| `[level=N]` | Heading level (`h1`–`h6`) |

### Common Landmark & Widget Roles

| Role | HTML Element |
|------|--------------|
| `banner` | `<header>` (top-level landmark) |
| `navigation` | `<nav>` |
| `main` | `<main>` |
| `contentinfo` | `<footer>` (top-level landmark) |
| `link` | `<a href>` |
| `button` | `<button>` |
| `textbox` | `<input type="text">`, `<textarea>` |
| `checkbox` | `<input type="checkbox">` |
| `listitem` | `<li>` |
| `heading` | `<h1>`–`<h6>` |

### Semantic Interaction Patterns

- **Chrome DevTools MCP**: call `take_snapshot()` to obtain fresh UIDs/refs, then invoke `click({ uid })`, `fill({ uid, value })`, or `take_screenshot({ uid })`. Re-snapshot after navigation or dynamic updates because refs are ephemeral.
- **Puppeteer ARIA Locators**: target accessible roles and names directly (`page.locator('aria/Sign Up[role="button"]').click()`) instead of brittle CSS chains.

### Related

| File | When to Read |
|------|-------------|
| [scripts-guide.md](scripts-guide.md) | Chrome DevTools MCP workflows and Puppeteer/CDP scripts |
| [SKILL.md](../SKILL.md) | Core inspection loop and red flags |

## Verification

Confirm target elements expose expected roles, accessible names, and state flags (`[expanded]`, `[disabled]`, `[checked]`) in a live browser snapshot after interaction.
