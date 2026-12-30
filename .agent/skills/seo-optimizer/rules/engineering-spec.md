---
title: Technical SEO and Structured Data Quality Gate
summary: Verify SSR/initial-HTML crawlability, canonical and sitemap/robots parity across trailing-slash and host policy, zero leaked staging noindex headers, truthful valid JSON-LD, and CWV/status-code hygiene.
kind: process
impact: high
tags: [seo, structured-data, metadata, search-indexing, release-gate]
applies_to: [seo-optimizer]
last_reviewed: "2026-12-30"
sources:
  - title: Google Search Central Crawling and Indexing
    url: https://developers.google.com/search/docs/crawling-indexing
  - title: Google Search Central JavaScript SEO Basics
    url: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
  - title: Google Search Central Intro to Structured Data
    url: https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data
  - title: Next.js Metadata and OG Images
    url: https://nextjs.org/docs/app/getting-started/metadata-and-og-images
  - title: Schema.org Documentation
    url: https://schema.org/docs/documents.html
---

# Technical SEO and Structured Data Quality Gate

## Preconditions

- Confirm canonical origin (`https://`, apex vs. `www`, trailing-slash convention), rendering strategy (SSR/SSG/ISR), locale/hreflang map, and intentional indexation rules.
- Verify environment-specific robots configuration so staging/preview `noindex` directives cannot leak into production.
- Confirm which Schema.org types accurately reflect visible content on each page template.

## Procedure

1. Verify indexable routes return accurate HTTP status codes (`200`, `301`/`308` without chains, genuine `404`/`410` rather than soft-404s) and serve core content, `<title>`, meta description, and canonical tags in initial HTML without relying on fragile CSR hydration.
2. Enforce exact URL parity across `<link rel="canonical">`, `sitemap.xml` / `sitemap.ts`, `robots.txt` / `robots.ts`, `metadataBase`, and internal `<a href>` links (matching scheme, host, and trailing slash).
3. Validate unique page titles (≤ 60 chars) and descriptions (≤ 160 chars), a single semantic `<h1>` with logical heading hierarchy, descriptive `alt` attributes, and Open Graph / Twitter cards with absolute image URLs.
4. Validate Schema.org JSON-LD markup for syntax, schema compliance, safe escaping, and strict parity with visible content—rejecting fabricated reviews or spam markup.
5. Run `seo-check` locally (`node --import tsx .agent/skills/seo-optimizer/scripts/seo_checker.ts`) and check Core Web Vitals readiness (sized media, viewport meta, clean crawl-budget handling for query parameters).

## Rollback

Revert metadata, `robots.txt`, redirect, or sitemap configuration immediately if production pages emit accidental `noindex`, canonical splits, redirect loops, soft-404 spikes, or structured-data validation failures.

## Exit Gate

Pass only when `seo-check` exits `0` without suppressed errors, production responses carry zero accidental `noindex` or host/trailing-slash canonical drift, sitemap URLs resolve `200 OK` and match canonicals, and JSON-LD validates cleanly against visible content.
