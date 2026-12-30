# Chrome Devtools Agent Rules

> Generated from 2 source rules for chrome-devtools v4.0.0. Do not edit directly.

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [ARIA Snapshot Format](rules/aria-snapshot.md) | Chrome DevTools MCP: call `take_snapshot()` to obtain fresh UIDs/refs, then invoke `click({ uid })`, `fill({ uid, value })`, or `take_screenshot({ uid })`. Re-snapshot after navigation or dynamic upda |
| standard | process | [Chrome DevTools MCP and Puppeteer Inspection Workflows](rules/scripts-guide.md) | When a Chrome DevTools MCP server is connected, drive live inspections directly with MCP tools rather than ad-hoc shell scripts: |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
