---
name: studio
description: Search validated design datasets for palette, typography, chart, and stack recommendations. Not for UI code or theory.
metadata:
  id: studio
  schema_version: 2.0.0
  type: executable
  category: design
  risk_tier: high
  version: 3.9.224
  author: pikakit
  triggers: [studio design search,design dataset query,studio palette recommendation]
  negative_triggers: [implement UI components,critique design theory]
  coordinates_with: [design-system,ai-artist,tailwind-kit]
  capabilities: [BM25 search,stack guidance,design recommendation,data validation]
  entrypoints:
    search: {script: .agent/skills/studio/scripts/search.ts,network: false,read_only: true,args_template: ["<query>",--root,"{project}",--format,json]}
    validate-data: {script: .agent/skills/studio/scripts/validate_data.ts,network: false,read_only: true,args_template: [--root,"{project}",--format,json]}
  platforms: [node,windows,linux,macos]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# Studio

Studio loads 24 strict CSV sources using a zero-dependency RFC-4180 parser, ranks validated rows, and can compose a design-system recommendation. Data, schema, and configuration failures throw structured `StudioError` values; an empty result is valid only after a successful load.

## Workflow

1. Select a search domain or stack.
2. Validate the query and result limit.
3. Load the configured CSV with strict headers and row widths.
4. Rank matching rows and return the stable `SearchResult` shape.
5. For design-system generation, parse reasoning JSON with file/category context and combine product, style, color, typography, and landing results.

## CLI

```bash
# Maintainer / kit repo — search & design system
npm run studio -- "fintech dashboard" --domain chart --json
npm run studio -- "SaaS" --stack nextjs
npm run studio -- "healthcare portal" --design-system --format markdown
npm run studio -- "healthcare portal" --design-system --json --persist --output-dir <dir>

# Maintainer / kit repo — validate CSV datasets
npm run validate:data
npm run validate:data -- --format json

# Consumer repo fallback (zero external npm dependencies)
node --import tsx .agent/skills/studio/scripts/search.ts "fintech dashboard" --domain product --json
node --import tsx .agent/skills/studio/scripts/validate_data.ts --format json
```

Supported `search.ts` options: `--domain`, `--stack`, `--max-results`, `--json`, `--design-system`, `--project-name`, `--format`, `--persist`, `--page`, and `--output-dir`. Supported `validate_data.ts` options: `--format text|json`. Invalid CLI flags return exit code `2`.

## Boundaries

- Studio recommends; it does not claim that a palette passes contrast checks or that generated UI has been tested.
- Persistence sanitizes project/page slugs and refuses path traversal outside `--output-dir`.
- Cache clear/stats and search use one process-local singleton. Failed loads are never cached.

## Release Gate

Require strict validation of all 24 CSV files, representative searches across repaired domains/stacks, reasoning regression tests, structured CLI errors, and TypeScript strict mode.

## References

- [CLI](scripts/search.ts)
- [Data validation](scripts/validate_data.ts)
- [Executable contract](rules/engineering-spec.md)
