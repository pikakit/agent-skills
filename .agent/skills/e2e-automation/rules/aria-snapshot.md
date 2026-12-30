---
title: ARIA Snapshot Pattern
summary: Use Playwright ARIA accessibility tree snapshots (toMatchAriaSnapshot and locator.ariaSnapshot) and semantic role-based locators for resilient, self-documenting structural assertions.
kind: reference
impact: standard
tags: [e2e-automation, playwright, aria, accessibility]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Playwright ARIA Snapshot Testing
    url: https://playwright.dev/docs/aria-snapshots
  - title: Playwright Best Practices
    url: https://playwright.dev/docs/best-practices
---

# ARIA Snapshot Pattern

## Guidance

Use ARIA accessibility tree snapshots to inspect interactive page structure and assert semantic DOM contracts without coupling tests to CSS classes, wrapper `<div>` hierarchies, or brittle XPath chains.

### Why ARIA Snapshots Outperform CSS Selectors

| CSS / XPath Selectors | ARIA Snapshots & Role Locators |
|---|---|
| Break on harmless Tailwind/layout refactors | Anchored to user-perceived accessibility semantics |
| Hide missing labels or broken landmark roles | Catch accessibility regressions alongside functional bugs |
| Hard for humans and agents to interpret in diffs | Readable YAML tree (`banner`, `main`, `navigation`, `button`) |

### YAML Snapshot Syntax

```yaml
- banner:
  - navigation "Primary":
    - link "Dashboard"
    - link "Billing"
- main:
  - heading "Invoices" [level=1]
  - list:
    - listitem:
      - link "INV-1042"
      - text /Paid/
```

### Modern Playwright Usage

Prefer Playwright's native `toMatchAriaSnapshot()` assertion and `locator.ariaSnapshot()` API over the deprecated `page.accessibility.snapshot()` method:

```typescript
import { test, expect } from '@playwright/test';

test('navigation and form expose accessible semantics', async ({ page }) => {
  await page.goto('/settings');

  // Assert accessible structure cleanly with regex support for dynamic values
  await expect(page.getByRole('main')).toMatchAriaSnapshot(`
    - heading "Account Settings" [level=1]
    - textbox "Display name"
    - button "Save changes"
  `);

  // Drive interactions with matching role-based locators
  await page.getByRole('textbox', { name: 'Display name' }).fill('Ada Lovelace');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText(/Saved/i);
});
```

### Snapshot Hygiene

1. Scope snapshots to a landmark or component container (`page.getByRole('main')`, `page.getByRole('dialog')`) rather than snapshotting the entire document body.
2. Replace volatile timestamps, IDs, or counts with regex matchers (`/\\d+ items/`) so snapshots do not flake across runs.
3. Capture fresh snapshots before deriving interactive handles; never hardcode session-specific `[ref=eN]` identifiers into committed E2E tests—translate discovered elements into `getByRole()` / `getByLabel()` locators.
4. Review snapshot updates intentionally in PR diffs; never blindly run `--update-snapshots` without checking why the accessible tree changed.
