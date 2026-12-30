# Knowledge Graph

This human-readable manifest records explicit relationships. Generated graph data may optimize traversal but cannot create relationships absent from source Markdown.

## Evidence and Safety

- [GOTCHA-001](gotchas/GOTCHA-001-cdp-prompt-targeting.md) informs [Antigravity CDP automation authority boundary](concepts/antigravity-cdp-automation.md).
- [Antigravity CDP automation authority boundary](concepts/antigravity-cdp-automation.md) defers authorization to the repository-root rule `.agent/rules/GEMINI.md`, cited as structured evidence by the concept.

## TypeScript Architecture

- [Import resolution](concepts/import-strategy.md) describes current repository behavior and constrains [ADR-001](decisions/ADR-001-path-alias.md).
- [ADR-001](decisions/ADR-001-path-alias.md) remains proposed because the current compiler configuration contains no alias mapping.

## Knowledge Architecture

- [IDE knowledge plane lifecycle](concepts/knowledge-wiki-architecture.md) is governed by [ADR-002](decisions/ADR-002-markdown-source-of-truth.md) and [ADR-003](decisions/ADR-003-evidence-gated-promotion.md).
- [ADR-004](decisions/ADR-004-derived-lexical-index.md) (accepted, implemented) depends on [ADR-002](decisions/ADR-002-markdown-source-of-truth.md) and cannot replace Markdown authority.
- [Skill metadata](concepts/claude-skill-metadata-standard.md) derives its claims from the tracked skill schema and audit implementation.

## Retrieval Boundary

Only applicable, non-superseded, non-future-dated active artifacts enter default retrieval. Stale volatile claims are excluded by default, whereas stale accepted+implemented decisions and verified invariants are retained with `stale: true` (`stale_durable_retained`) and surfaced as lint warnings until re-verified. `templates/`, `archive/`, `generated/`, and raw evidence are excluded unless a caller explicitly requests those layers.
