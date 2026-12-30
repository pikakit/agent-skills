---
title: Chrome DevTools MCP and Puppeteer Inspection Workflows
kind: process
impact: standard
tags: [chrome-devtools, mcp, puppeteer, cdp, web-vitals]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Chrome DevTools Documentation
    url: https://developer.chrome.com/docs/devtools/
  - title: Puppeteer Documentation
    url: https://pptr.dev/
  - title: Interaction to Next Paint (INP)
    url: https://web.dev/articles/inp
---

# Chrome DevTools MCP & Puppeteer Inspection Workflows

## Preconditions

Record the target URL, viewport, authentication posture, throttling profile, and acceptance criteria before capturing browser evidence. Never save unredacted `Authorization` headers, cookies, or session tokens in outputs.

## Procedure

### 1. Preferred Path: Chrome DevTools MCP Tool Workflows

When a Chrome DevTools MCP server is connected, drive live inspections directly with MCP tools rather than ad-hoc shell scripts:

| Goal | MCP Tool Sequence |
|---|---|
| Navigate & verify load | `navigate_page({ url })` -> verify final URL (no silent auth redirect) |
| Discover interactive targets | `take_snapshot()` -> read ARIA tree roles, states, and element UIDs |
| Interact semantically | `fill({ uid, value })` / `click({ uid })` -> re-run `take_snapshot()` |
| Capture console & network | `list_console_messages({ types: ["error", "warn"] })`, `list_network_requests()` |
| Visual evidence | `take_screenshot({ fullPage: true })` or target specific `uid` |
| Performance & CWV trace | `performance_start_trace({ reload: true, autoStop: true })` -> inspect LCP, CLS, INP, and long tasks |

### 2. Self-Contained Puppeteer / CDP Script (Navigation, Console, Network, Screenshot)

When no MCP server is attached and `puppeteer` is installed in the project, run a bounded script with deterministic waits, header redaction, and `finally` cleanup:

```typescript
import puppeteer from 'puppeteer';

const REDACTED_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-api-key']);

async function inspectPage(url: string) {
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    const consoleErrors: string[] = [];
    const failedRequests: Array<{ url: string; status: number; headers: Record<string, string> }> = [];

    page.on('console', msg => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        consoleErrors.push(`[${msg.type()}] ${msg.text()}`);
      }
    });
    page.on('pageerror', err => consoleErrors.push(`[pageerror] ${err.message}`));
    page.on('response', res => {
      if (res.status() >= 400) {
        const safeHeaders = Object.fromEntries(
          Object.entries(res.headers()).filter(([k]) => !REDACTED_HEADERS.has(k.toLowerCase())),
        );
        failedRequests.push({ url: res.url(), status: res.status(), headers: safeHeaders });
      }
    });

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30_000 });
    await page.screenshot({ path: 'inspection-full.png', fullPage: true });

    // Semantic interaction via Puppeteer ARIA locator (no fragile nth-child paths)
    const submitBtn = page.locator('aria/Sign Up[role="button"]');
    if (await submitBtn.setTimeout(2_000).waitHandle().catch(() => null)) {
      await submitBtn.click();
    }

    // Raw CDP Accessibility tree snapshot
    const cdp = await page.createCDPSession();
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');

    return { finalUrl: page.url(), consoleErrors, failedRequests, axNodeCount: nodes.length };
  } finally {
    await browser.close();
  }
}
```

### 3. Capturing Core Web Vitals (TTFB, FCP, LCP, CLS, INP)

Collect **INP** via `PerformanceObserver` (`type: 'event'`, `durationThreshold: 16`) alongside TTFB, FCP, LCP, and CLS, then perform a real user interaction before reading metrics:

```typescript
import puppeteer from 'puppeteer';

async function captureWebVitals(url: string, interactionAria?: string) {
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();

    await page.evaluateOnNewDocument(() => {
      const vitals: Record<string, number> = { cls: 0, inp: 0 };
      (window as unknown as { __vitals: Record<string, number> }).__vitals = vitals;

      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.name === 'first-contentful-paint') vitals.fcp = entry.startTime;
        }
      }).observe({ type: 'paint', buffered: true });

      new PerformanceObserver(list => {
        const last = list.getEntries().at(-1);
        if (last) vitals.lcp = last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });

      new PerformanceObserver(list => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
          if (!entry.hadRecentInput) vitals.cls += entry.value ?? 0;
        }
      }).observe({ type: 'layout-shift', buffered: true });

      new PerformanceObserver(list => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { interactionId?: number }>) {
          if (entry.interactionId && entry.duration > vitals.inp) vitals.inp = entry.duration;
        }
      }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    });

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30_000 });
    if (interactionAria) {
      await page.locator(`aria/${interactionAria}`).click();
    }

    return await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const vitals = (window as unknown as { __vitals: Record<string, number> }).__vitals;
      return {
        ttfb: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        fcp: vitals.fcp ? Math.round(vitals.fcp) : null,
        lcp: vitals.lcp ? Math.round(vitals.lcp) : null,
        cls: Number(vitals.cls.toFixed(4)),
        inp: Math.round(vitals.inp),
      };
    });
  } finally {
    await browser.close();
  }
}
```

### Related

| File | When to Read |
|------|-------------|
| [aria-snapshot.md](aria-snapshot.md) | ARIA accessibility tree notation and semantic targeting |
| [SKILL.md](../SKILL.md) | Core inspection loop and LLM red flags |

## Rollback

Close any spawned headless browser instances, remove temporary inspection screenshots or traces containing environment state, and restore the target baseline before retrying.

## Exit Gate

Complete only with reproducible console, network, ARIA, or Web Vitals evidence captured against the intended URL (confirming no unintended auth/error redirect) and all sensitive headers redacted.
