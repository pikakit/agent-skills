---
title: Playwright Reliability and Flake Elimination
summary: Enforce accessible role/label locators, web-first auto-retrying assertions, banning waitForTimeout and networkidle crutches, trace/video failure artifacts, and --repeat-each=10 flake verification.
kind: code
impact: high
tags: [playwright, e2e, locators, flake, reliability]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Playwright Best Practices
    url: https://playwright.dev/docs/best-practices
  - title: Playwright Locators Guide
    url: https://playwright.dev/docs/locators
  - title: Playwright Web-First Assertions
    url: https://playwright.dev/docs/test-assertions
  - title: Playwright Trace Viewer
    url: https://playwright.dev/docs/trace-viewer
---

# Playwright Reliability and Flake Elimination

## Incorrect

```typescript
import { test, expect } from '@playwright/test';

test('checkout order (flaky anti-patterns)', async ({ page }) => {
  await page.goto('/checkout', { waitUntil: 'networkidle' });
  // Brittle CSS/nth-child selectors break on benign layout edits
  await page.locator('.form-grid > div:nth-child(2) input').fill('ada@example.com');
  await page.locator('.btn-primary').click();

  // Arbitrary sleep masks races and slows CI
  await page.waitForTimeout(3000);

  // Non-retrying instant read fails intermittently under async rendering
  const visible = await page.locator('.toast-success').isVisible();
  expect(visible).toBe(true);
});
```

## Correct

```typescript
import { test, expect } from '@playwright/test';

// playwright.config.ts diagnostics baseline:
// retries: process.env.CI ? 2 : 0,
// use: { trace: 'on-first-retry', screenshot: 'only-on-failure', video: 'retain-on-failure' }

test('checkout submits order and shows confirmation', async ({ page }) => {
  await page.goto('/checkout');

  // 1. Accessible locator hierarchy: getByRole -> getByLabel -> getByTestId (fallback)
  await page.getByLabel('Email address').fill('ada@example.com');

  // 2. Synchronize on concrete API response + web-first auto-retrying assertions
  const orderResponse = page.waitForResponse(
    res => res.url().endsWith('/api/orders') && res.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Place order' }).click();
  expect((await orderResponse).ok()).toBe(true);

  await expect(page.getByRole('status')).toHaveText(/Order confirmed/i);
  await expect(page).toHaveURL(/\/orders\/[\w-]+$/);
});
```

## Verification

1. Confirm zero occurrences of `waitForTimeout`, `setTimeout`, `waitUntil: 'networkidle'`, or brittle positional CSS/XPath chains in new or modified specs.
2. Verify `playwright.config.ts` preserves failure diagnostics (`trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, `retries: 0` locally) and isolated per-test `BrowserContext` state.
3. Run modified specs under stress (`npm exec --no -- playwright test <spec> --repeat-each=10` using the repo's local Playwright binary) and require 10/10 passes with zero retries; inspect the Playwright Trace Viewer on any single failure to fix the root race rather than raising timeouts.
