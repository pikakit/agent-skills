# E2e Automation Agent Rules

> Generated from 2 source rules for e2e-automation v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | code | [Playwright Reliability and Flake Elimination](rules/playwright-reliability.md) | Enforce accessible role/label locators, web-first auto-retrying assertions, banning waitForTimeout and networkidle crutches, trace/video failure artifacts, and --repeat-each=10 flake verification. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [ARIA Snapshot Pattern](rules/aria-snapshot.md) | Use Playwright ARIA accessibility tree snapshots (toMatchAriaSnapshot and locator.ariaSnapshot) and semantic role-based locators for resilient, self-documenting structural assertions. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
