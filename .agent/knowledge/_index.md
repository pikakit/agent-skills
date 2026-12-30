# PikaKit Knowledge Plane

Markdown artifacts listed under **Active Knowledge** are the durable source of truth. IDE session state is transient; evidence records are immutable; generated catalogs and indexes are disposable derivatives.

## Active Knowledge

### Decisions

- [ADR-001: Introduce path aliases only with resolver parity](decisions/ADR-001-path-alias.md) — proposed, not implemented
- [ADR-002: Keep durable knowledge in reviewable Markdown](decisions/ADR-002-markdown-source-of-truth.md) — accepted, implemented
- [ADR-003: Replace autonomous clustering with evidence-gated promotion](decisions/ADR-003-evidence-gated-promotion.md) — accepted, implemented
- [ADR-004: Prefer a derived lexical index before SQLite FTS5](decisions/ADR-004-derived-lexical-index.md) — accepted, implemented

### Concepts

- [TypeScript import resolution follows configured resolvers](concepts/import-strategy.md)
- [Antigravity CDP automation authority boundary](concepts/antigravity-cdp-automation.md)
- [Skill metadata is governed by the tracked schema](concepts/claude-skill-metadata-standard.md)
- [IDE knowledge plane lifecycle](concepts/knowledge-wiki-architecture.md)

### Gotchas

- [GOTCHA-001: Prompt actions can collide with transcript text](gotchas/GOTCHA-001-cdp-prompt-targeting.md) — observed; requires a sanitized fixture before promotion

### Signals, Playbooks, and Invariants

No active artifacts yet. Empty categories are not counted as knowledge.

## Non-Active Content

- `templates/` contains authoring templates and is excluded from retrieval and active inventory.
- `archive/` is reserved for superseded source material and is excluded from default retrieval.
- `generated/` contains deterministic derived artifacts and is never authoritative.
- `evidence/` contains immutable evidence records; evidence is not itself an instruction.

## Inventory

| Kind | Active |
|---|---:|
| Decisions | 4 |
| Concepts | 4 |
| Gotchas | 1 |
| Signals | 0 |
| Playbooks | 0 |
| Invariants | 0 |
| **Total durable artifacts** | **9** |

## Promotion Policy

- Capture only the smallest useful observation, with provenance and scope.
- Secret scanning precedes every persisted evidence or knowledge write.
- Repetition, commits, completed sessions, or model confidence never authorize promotion.
- Accepted decisions are distinct from implemented decisions.
- Stale volatile claims (signals, gotchas, concepts, playbooks, and unimplemented decisions), future-dated, superseded, contradictory, or inapplicable artifacts are excluded from default context packs; stale accepted+implemented decisions and verified invariants are retained with `stale: true` (`stale_durable_retained`) and surfaced as lint warnings until re-verified.
- Index, graph, and retrieval artifacts must compile deterministically from Markdown.
