---
name: typescript-expert
description: Strict TypeScript type-system, API, configuration, and migration guidance for type errors, generics, narrowing, or tsconfig. Not for JavaScript-only runtime diagnosis.
metadata:
  id: typescript-expert
  schema_version: "2.0.0"
  type: hybrid
  category: quality
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: [TypeScript, type error, generic type, type narrowing, tsconfig]
  negative_triggers: [JavaScript runtime only, CSS styling, database schema only]
  coordinates_with: [code-craft, react-pro, nextjs-pro, test-architect]
  capabilities: [design sound public types, configure strict compilation, diagnose type-system failures]
  entrypoints:
    ts-hygiene: {script: .agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [node, web]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# TypeScript Expert

Design sound public types, enforce TypeScript 5.8–6.0 strictness and erasable syntax, align ESM/bundler module resolution, and diagnose type-checking performance failures without weakening safety.

## Strict Type-Safety Doctrine

- **Ban silent escapes**: reject `any`, `as unknown as T`, unverified `!`, `@ts-ignore`, and `@ts-nocheck`. Type untrusted inputs (`JSON.parse`, HTTP, env, `catch (err: unknown)`) as `unknown` and narrow with verified checks or schemas. Permit `@ts-expect-error` only with a concrete reason.
- **Sound narrowing & domain modeling**: replace overlapping optionals with discriminated unions checked via `assertNever(x: never)`; use `satisfies`, `NoInfer<T>`, branded primitives (`UserId`, `OrderId`), and `in`/`out` variance annotations.
- **Erasable & explicit public APIs**: prefer `as const` objects over runtime `enum`, avoid constructor parameter properties under `erasableSyntaxOnly`, and annotate exported return types to prevent `TS4023` and support `isolatedDeclarations`.
- **TS 6.0 config hygiene**: remove deprecated `baseUrl` (`TS5107`), declare explicit `types` where needed, never mix `noEmit: true` with `declaration: true`, and pair `verbatimModuleSyntax` with `moduleResolution: "nodenext"` or `"bundler"`.

## TSConfig & Performance Diagnosis

Baseline strict template: [tsconfig-strict.json](rules/tsconfig-strict.json).

| Symptom | Diagnostic Command | Targeted Fix |
|---|---|---|
| Type errors / unsound casts | `tsc --noEmit` | Narrow `unknown`, add `NoInfer<T>`, fix discriminated union branch |
| Slow type-checking | `tsc --noEmit --extendedDiagnostics` & `--generateTrace ./ts-trace` | Annotate public return types, use `interface extends` over `&`, avoid huge union products |
| Module / export mismatch | `tsc --noEmit --traceResolution` / `npm exec --no -- @arethetypeswrong/cli --pack .` | Align `nodenext` vs `bundler`, put `"types"` first in `exports`, separate `.d.ts`/`.d.cts` |
| `TS2589` / `TS4023` | Inspect recursive conditionals & exported inferences | Convert to tail-recursive accumulators, cap depth, export/annotate return types |
| Slow monorepo builds | Inspect workspace graph | Use solution-style `tsconfig.json` (`files: []` + `references`) + `tsc -b` |

## CLI

```bash
# Offline static TypeScript hygiene audit (tsconfig TS 6.0 flags, @ts-ignore/@ts-nocheck, unsafe casts)
node --import tsx .agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts [targetDir] [--root <dir>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [ts-hygiene]` in text mode), `1` errors found, `2` invalid flags or runtime error.

## Boundaries

Route general code structure to `code-craft`, React/Next.js typing to `react-pro`/`nextjs-pro`, and test architecture to `test-architect`.

## Resource Map (5 Rules + Templates)

Full compiled rule summary in [AGENTS.md](AGENTS.md).

| Area | Rules & Templates |
|---|---|
| **Config & TS 6.0** | [TSConfig & TS 6.0 Readiness](rules/tsconfig-and-ts6-readiness.md) · [tsconfig-strict.json](rules/tsconfig-strict.json) |
| **Soundness & Types** | [Type Narrowing & Soundness](rules/type-narrowing-and-soundness.md) · [Generics & Conditional Types](rules/generics-and-conditional-types.md) · [utility-types.ts](rules/utility-types.ts) |
| **Scale & Modules** | [Monorepo & Compiler Performance](rules/monorepo-and-compiler-performance.md) · [Module Resolution & ESM](rules/module-resolution-and-esm.md) |
