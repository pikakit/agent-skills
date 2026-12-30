---
name: knowledge-graph
description: This skill should be used when the user asks to trace symbol usage, map code dependencies, assess refactoring impact, or model repository relationships.
metadata:
  id: knowledge-graph
  schema_version: "2.0.0"
  type: knowledge
  category: architecture
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["find all usages of a symbol", "map repository dependencies", "assess refactoring impact", "build a code relationship graph"]
  negative_triggers: ["search for a literal string", "perform an automated refactor", "design a greenfield architecture"]
  coordinates_with: [code-review, system-design, typescript-expert]
  capabilities: ["semantic dependency analysis", "impact analysis", "graph modeling", "evidence-backed architecture mapping"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Knowledge Graph

Trace symbol definitions, callers, re-exports, and refactoring blast radius by combining language-aware semantic analysis with targeted textual corroboration—and explicitly disclosing every static-analysis blind spot.

> **Capability Notice:** This is a **knowledge-only skill with no built-in executable AST script**. Never invent or claim a built-in graph CLI; use only tools verified in the workspace (TypeScript Compiler API, LSP, `ts-morph`, `tree-sitter`, `tsc`, or `ripgrep`).

## Semantic Analysis Toolkit (Prefer Top-Down)

| Tier | Tooling | What It Proves |
|---|---|---|
| **1. Semantic / Type-Checked** | Language Server Protocol (LSP) references/call hierarchy, TypeScript Compiler API (`ts.createProgram`), `ts-morph`, `tsc --noEmit` | Exact symbol identity across aliases, barrel re-exports, generics, overrides, and project references |
| **2. Syntactic AST** | `tree-sitter` queries / language AST parsers | Structural imports, calls, and declarations without full type resolution |
| **3. Text Corroboration** | `ripgrep` (`rg`) with word boundaries | Config files, templates, SQL, YAML, dynamic string keys, and doc references missed by compilers |

## Workflow

1. Pin repository revision, target symbol's semantic identity (module + export/member), tsconfig/build graph, and scope (including monorepo workspaces).
2. Run the highest-fidelity available semantic lookup to resolve definitions, imports, barrel re-exports, call sites, type implementations, and test fixtures.
3. Corroborate with `ripgrep` across non-code boundaries (configs, scripts, route manifests, templates, migrations).
4. Record directed edges with explicit provenance (`file:line`, relationship type, method: `lsp`/`ast`/`text`).
5. Partition blast radius into **direct callers**, **transitive dependents**, **generated/config boundaries**, and **uncertain runtime surfaces**.
6. Spot-check representative edges directly in source and run affected tests or typechecks to validate completeness.

## Static Analysis Blind Spots (Must Disclose)

Static graphs cannot prove completeness across:
- Dynamic dispatch, reflection, decorators, and dependency-injection containers (`container.resolve(...)`).
- Dynamic imports (`import(expr)`), `eval`, `new Function`, or string-keyed lookup tables/registries.
- Codegen boundaries (Prisma, GraphQL, OpenAPI, Protobuf, route/barrel generators) and framework file-system conventions.
- External consumers across separate repositories, webhooks, queues, or database triggers.

## LLM Red Flags

- Claiming a "complete call graph" from plain text `grep`/`rg` alone while missing aliased imports, barrel re-exports, or shadowed names.
- Fabricating an executable AST graph script or claiming LSP/compiler analysis ran when only regex search was performed.
- Omitting dynamic dispatch, DI containers, generated files, or config-driven references from the impact disclaimer.
- Ignoring monorepo `tsconfig` project references or workspace packages outside the immediate folder.

## Boundaries & Resources

Route architecture redesigns to `system-design`, diff review to `code-review`, and complex TS type diagnostics to `typescript-expert`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Edge provenance, blind-spot disclosure, and impact-analysis exit gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
