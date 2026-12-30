---
name: "e2e-automation"
description: "End-to-end browser automation guidance for stable, accessible, observable user-journey tests. Use for browser test architecture and flaky E2E diagnosis. Do not use for unit-test-only work or manual browser inspection."
metadata:
  id: "e2e-automation"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["end-to-end test","browser automation","Playwright","flaky E2E","user journey test"]
  negative_triggers: ["unit test only","manual browser inspection","native mobile test"]
  coordinates_with: ["test-architect","chrome-devtools","debug-pro"]
  capabilities: ["design resilient browser tests","choose accessible locators","diagnose E2E flakiness"]
  platforms: ["web"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# E2E Automation

Build stable, accessible, observable Playwright user-journey tests with zero tolerance for hidden flake. Reserve E2E for critical cross-layer journeys (auth, checkout/core CRUD, permissions, navigation); push combinatorial edge cases down to `test-architect`.

## Resilient Locator Hierarchy

Select elements by user-facing semantics in strict priority order:

| Priority | Locator | Use When |
|---|---|---|
| **1 (First)** | `getByRole(role, { name })` | Buttons, links, headings, textboxes, dialogs—verifies accessibility simultaneously |
| **2** | `getByLabel()` / `getByPlaceholder()` / `getByText()` | Form fields and visible copy when role alone is ambiguous |
| **3 (Fallback)** | `getByTestId()` | Dynamic lists, dense data grids, localized text, or non-semantic containers |
| **Forbidden** | Brittle CSS chains (`.card > div:nth-child(3)`), Tailwind classes, XPath | Breaks on benign styling or markup refactors |

For accessibility-tree snapshots and semantic ref discovery, read [rules/aria-snapshot.md](rules/aria-snapshot.md).

## Auto-Waiting & Web-First Assertions

- **Ban arbitrary sleeps**: never use `page.waitForTimeout()` or `setTimeout()`.
- **Trust auto-waiting**: actions (`click`, `fill`, `selectOption`) wait for visibility, stability, and actionability automatically.
- **Use web-first assertions**: `await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveURL()`, `toBeEnabled()`—never non-retrying `isVisible()` or `textContent()` checks.
- **Wait on real signals**: avoid `networkidle` crutches; synchronize on observable UI state or specific `page.waitForResponse(...)`.

## Isolated Data & Execution State

- **Fresh `BrowserContext` per test**: zero leaked cookies, storage, or page state across tests.
- **Parallel-safe fixtures**: seed unique per-test data via API/fixtures and clean up deterministically; isolate mutable server records per worker when reusing `storageState`.
- **Keep app boundaries real**: stub (`page.route`) only unstable third-party services, not your own primary backend.
- **Guaranteed teardown**: close contexts and spawned servers even when tests fail.

## Failure Artifacts & Flake Triage

| Config | Value | Purpose |
|---|---|---|
| `retries` | CI: `2`, Local: `0` | Surface races immediately locally; capture traces on CI retry |
| `trace` | `'on-first-retry'` | Full DOM snapshots, console logs, and network waterfall |
| `screenshot` | `'only-on-failure'` | Immediate visual state without artifact bloat |
| `video` | `'retain-on-failure'` | Temporal context for redirects, animations, and races |

Treat any test that passes only on retry as a **flake defect**: inspect the trace waterfall, fix the race or state leak, and verify stability with `--repeat-each=10`.

## Boundaries & Resources

Route unit/integration strategy to `test-architect`, manual DevTools/CWV inspection to `chrome-devtools`, and deep defect tracing to `debug-pro`.
- [rules/playwright-reliability.md](rules/playwright-reliability.md) — Accessible locators, web-first assertions, banning sleeps/`networkidle`, failure artifacts, and `--repeat-each=10` flake verification.
- [rules/aria-snapshot.md](rules/aria-snapshot.md) — Accessibility-tree snapshot format and role-based interaction pattern.
- [AGENTS.md](AGENTS.md) — Compiled mandatory rule index.
