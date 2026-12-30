---
title: Semantic Impact Analysis Gate
summary: Require pinned revisions, compiler/LSP-backed symbol resolution with file:line provenance, ripgrep corroboration for config/string surfaces, and explicit disclosure of dynamic-dispatch blind spots.
kind: process
impact: standard
tags: [code-graph, semantic-analysis, impact, ast]
applies_to: [knowledge-graph]
last_reviewed: "2026-12-30"
sources:
  - title: TypeScript Project References Handbook
    url: https://www.typescriptlang.org/docs/handbook/project-references.html
  - title: TypeScript TSConfig Reference
    url: https://www.typescriptlang.org/tsconfig/
---

# Semantic Impact Analysis Gate

## Preconditions

- Pin repository revision, language/runtime, workspace or `tsconfig` project references, and analysis scope.
- Identify the target by semantic identity (declaring file + symbol/member), never by bare identifier name alone.
- Verify which analysis tools are actually available locally (LSP, TypeScript Compiler API/`ts-morph`, `tree-sitter`, `ripgrep`); never fabricate an unverified graph tool.

## Procedure

1. Resolve definitions, aliased imports, barrel re-exports, callers, interface implementations, and test references with the highest-fidelity semantic tool available; surface incomplete projects or compile errors.
2. Corroborate across non-compiled surfaces (JSON/YAML configs, route tables, templates, migrations, scripts) using targeted `ripgrep` queries.
3. Record every reported edge with exact `file:line`, relationship type, and provenance (`lsp`, `ts-compiler`, `ast`, or `text`).
4. Classify impact into direct dependents, transitive dependents, generated/config surfaces, and uncertain runtime surfaces.
5. Explicitly disclose blind spots: dynamic dispatch, reflection, DI containers, `eval`/dynamic `import()`, string-keyed registries, codegen outputs, and external repository consumers.
6. Verify representative edges in source and identify affected test suites and code owners.

## Rollback

Analysis is read-only. If repository revision, build configuration, or generated outputs change mid-analysis, discard stale edge findings and rebuild from the current pinned revision.

## Exit Gate

Pass only when every reported edge carries verifiable `file:line` and method provenance, compiler or index gaps are disclosed, dynamic/runtime blind spots are explicitly called out, and representative affected checks or source reads confirm the blast radius.
