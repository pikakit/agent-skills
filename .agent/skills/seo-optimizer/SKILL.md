---
name: seo-optimizer
description: Audit technical SEO, improve search snippets, design structured data, and diagnose indexing and crawling issues. Not for runtime profiling or copywriting.
metadata:
  id: seo-optimizer
  schema_version: "2.0.0"
  type: hybrid
  category: content
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [audit technical SEO, improve search snippets, design structured data, diagnose indexing and crawling issues]
  negative_triggers: [profile runtime performance, write long-form marketing content, guarantee a search ranking]
  coordinates_with: [perf-optimizer, copywriting, nextjs-pro]
  capabilities: [crawlability review, indexing diagnostics, metadata review, structured data design]
  entrypoints:
    seo-check: {script: .agent/skills/seo-optimizer/scripts/seo_checker.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [web, Google Search]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# SEO Optimizer

Make pages unambiguously crawlable, canonicalized, indexable, and accurately represented in search snippets—without promising search rankings or shipping deceptive markup.

## Workflow

1. Establish canonical host (`https://`, apex vs. `www`, trailing-slash policy), rendering strategy (SSR/SSG/ISR vs. CSR), target locales (`hreflang`), and baseline Search Console/crawl data.
2. Audit crawlability and status codes: `robots.txt`, XML sitemaps, clean `200`/`301`/`404`/`410` responses (no soft-404s), redirect chains, and `<link rel="canonical">` parity.
3. Verify server-rendered initial HTML contains the primary content, unique `<title>`, meta description, single semantic `<h1>`, and crawlable `<a href>` internal links.
4. Emit Schema.org JSON-LD only for visible, truthful page content (`Organization`, `Article`, `Product`, `BreadcrumbList`), escaped safely against `</script>` injection.
5. Inspect Core Web Vitals (`LCP`, `INP`, `CLS`) and crawl-budget hygiene (blocking infinite faceted/filter URLs); keep lab traces distinct from CrUX field data.
6. Run `seo-check` locally, validate rendered HTML and structured data, and monitor indexing coverage after release.

## LLM Red Flags

- Shipping indexable landing/marketing pages as empty client-side-rendered shells (`<div id="root">`) where `<title>`, canonical, and core copy depend on delayed JS hydration.
- Letting Next.js `metadataBase`, `robots.ts`, `sitemap.ts`, and `trailingSlash` disagree (e.g., sitemap lists `/blog/` while canonical emits `/blog` or `http://localhost:3000`).
- Leaking staging `noindex`, `X-Robots-Tag: noindex`, or `Disallow: /` into production deployments.
- Emitting spammy or mismatched JSON-LD (fabricated `AggregateRating`, hidden FAQ markup, or unescaped user text inside `<script type="application/ld+json">`).
- Returning HTTP `200` on missing routes/items (soft 404) or letting un-sized hero images/webfonts degrade `CLS`/`LCP` and waste crawl budget on infinite query permutations.

## Boundaries

Do not use hidden text, doorway pages, fabricated authority, or manipulative automated content. Route conversion copy to `copywriting`, runtime/CWV profiling to `perf-optimizer`, and App Router rendering architecture to `nextjs-pro`.

## CLI

```bash
# Direct / consumer repo execution
node --import tsx .agent/skills/seo-optimizer/scripts/seo_checker.ts [targetDir] [--root <dir>] [--format text|json]

# Integrated kit checklist / verification suite
npm run checklist -- [project]
npm run verify -- [project] --url <url>
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints warnings in text mode), `1` SEO errors found, `2` invalid flags or runtime error.

## Resources

| Resource | Purpose |
|---|---|
| [scripts/seo_checker.ts](scripts/seo_checker.ts) | Automated HTML & Next.js App Router metadata/heading audit (`seo-check` entrypoint) |
| [rules/engineering-spec.md](rules/engineering-spec.md) | Crawlability, canonicalization, structured data, and rollback gate |
| [AGENTS.md](AGENTS.md) | Compiled rule manifest |
