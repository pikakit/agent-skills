---
name: "chrome-devtools"
description: "Evidence-driven browser diagnosis with Chrome DevTools for DOM, accessibility, network, performance, and runtime behavior. Use for inspecting a running web page. Do not use for source-only review without a browser target."
metadata:
  id: "chrome-devtools"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "standard"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["Chrome DevTools","inspect webpage","network trace","browser performance","accessibility tree"]
  negative_triggers: ["source-only review","native mobile debugging","server shell diagnosis"]
  coordinates_with: ["e2e-automation","perf-optimizer","debug-pro"]
  capabilities: ["capture browser evidence","diagnose network and runtime failures","inspect accessibility state"]
  platforms: ["web"]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Chrome DevTools

Diagnose live web applications from direct browser evidence — console errors, network waterfalls, computed DOM/CSS state, ARIA accessibility trees, and Core Web Vitals traces — rather than guessing from source code.

## Core Inspection Loop

1. **Reproduce on live target**: Confirm exact URL, viewport, auth state, and network/CPU throttling; verify the page did not silently redirect to a login or error shell.
2. **Capture Console & Network first**: Collect `error`/`warn` console logs, uncaught promise rejections, HTTP ≥ 400 responses, failed CORS preflights, blocked mixed content, and slow waterfall segments.
3. **Inspect ARIA Tree & Computed Styles**: Prefer semantic ARIA snapshots (`role`, accessible name, `[ref=eN]`, `[expanded]`, `[disabled]`) over brittle CSS paths; inspect computed box model, stacking context, and overflow in DOM styles.
4. **Trace Performance & Core Web Vitals**: Record `TTFB`, `FCP`, `LCP`, `CLS`, `INP`, and main-thread long tasks (> 50ms) under consistent throttling before proposing fixes.
5. **Re-capture after change**: Repeat the exact navigation/interaction flow and compare before/after browser evidence.

## Headless & Puppeteer Script Hygiene

- **Deterministic waits only**: Use explicit readiness conditions (`waitForSelector`, `domcontentloaded`, `networkidle2`, bounded timeouts) — never blind `sleep` loops.
- **Clean lifecycle**: Always close pages and browser instances in `finally` blocks so headless Chromium processes never leak.
- **Semantic targeting**: Discover elements via ARIA snapshot refs (`[ref=eN]`) or accessible roles/labels instead of fragile `.div > span:nth-child(3)` selectors.
- **Redaction boundary**: Strip cookies, `Authorization` headers, tokens, and PII before saving screenshots, HAR exports, or console dumps.

## LLM Red Flags

- Diagnosing layout shifts, z-index clipping, or CORS failures purely from static code without inspecting computed styles or network headers in a browser.
- Declaring a page "error-free" after inspecting initial load without exercising the interactive flow that triggers runtime failures.
- Treating a failed navigation, timeout, or auth redirect screenshot as a valid verification pass.
- Writing hardcoded `setTimeout(5000)` waits or fragile nth-child selectors in headless Puppeteer scripts.
- Leaving Chromium processes running after script failure or leaking auth tokens in captured network logs.
- Presenting synthetic local DevTools timings as production field Core Web Vitals.

## Resource Map (2 Rules)

Load only the reference matching the active inspection task; compact manifest in [AGENTS.md](AGENTS.md).

| File | Focus |
|---|---|
| [aria-snapshot.md](rules/aria-snapshot.md) | YAML ARIA accessibility tree syntax, semantic roles, state flags (`[checked]`, `[disabled]`, `[expanded]`), and semantic targeting |
| [scripts-guide.md](rules/scripts-guide.md) | Chrome DevTools MCP workflows and self-contained Puppeteer/CDP snippets for console, network, ARIA, screenshots, and CWV (TTFB/FCP/LCP/CLS/INP) |

## Boundaries

- Route end-to-end automated regression suites to `e2e-automation`, performance bottleneck optimization to `perf-optimizer`, and multi-layer root-cause investigation to `debug-pro`.
- Do not use this skill when no running browser target exists (route source-only inspection to `code-review`).
