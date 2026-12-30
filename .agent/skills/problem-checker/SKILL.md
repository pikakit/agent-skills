---
name: problem-checker
description: >-
  Runs bounded TypeScript diagnostics and transactional local auto-fixes. Use after source changes, before completion, or when TypeScript diagnostics must be classified. NOT for semantic debugging or broad code review.
metadata:
  id: problem-checker
  schema_version: "2.0.0"
  type: executable
  category: quality
  risk_tier: critical
  version: "3.9.224"
  author: pikakit
  triggers: [TypeScript diagnostics, transactional auto-fix, pre-completion error gate]
  negative_triggers: [root cause investigation, architectural code review]
  coordinates_with: [debug-pro, code-review, typescript-expert]
  capabilities: [diagnostic classification, bounded auto-fix, regression rollback]
  entrypoints:
    check: {script: .agent/skills/problem-checker/scripts/check_problems.ts, network: false, read_only: true, args_template: ["--root", "{project}", "--format", "json"]}
  platforms: [node, windows, linux, macos]
  last_reviewed: "2026-12-30"
  review_interval_days: 90
---

# Problem Checker

Run the TypeScript checker (including solution-style `tsconfig.json` project references), distinguish diagnostics from operational errors, and keep bounded local auto-fixes only when the next check improves the diagnostic fingerprint set.

## Workflow

1. Resolve the project root, local TypeScript binary, and runnable `tsconfig` targets (expanding solution-style `files: []` + `references` into read-only `tsc --noEmit --pretty false -p <refConfig>` runs).
2. Execute `tsc --noEmit --pretty false` without a shell and merge/deduplicate diagnostics.
3. Return `CLEAN`, `BLOCKED`, `ERROR`, or `SKIPPED` (`SKIPPED (not_configured):` when no `tsconfig.json` exists); never convert a checker failure or missing config into a fake clean pass.
4. With `--fix`, snapshot original bytes, reject paths outside the project root, and run up to `MAX_CYCLES = 3` bounded transactional fix cycles.
5. Roll back the full cycle byte-for-byte when it introduces a new diagnostic, fails to reduce diagnostics, or the checker returns `ERROR`.

## CLI

```bash
# Maintainer / kit repo
npm run problem-check -- [directory] [--root <dir>] [--fix] [--format text|json]
npm run problem-check -- --fix --json [directory]

# Consumer repo fallback
node --import tsx .agent/skills/problem-checker/scripts/check_problems.ts --root <dir> [--fix] [--format json]
```

Exit codes are `0` for `CLEAN` or `SKIPPED`, `1` for `BLOCKED` (diagnostics remain; text mode prints up to 25 diagnostics), and `2` for configuration, CLI usage, or checker errors. JSON mode (`--json` or `--format json`) emits one parseable document.

## Boundaries

- Bounded auto-fix (`--fix`) supports only explicit local patterns: missing known React hook/utility imports, common Next.js imports (`Image`, `Link`, `usePathname`, `useRouter`, `useSearchParams`), React `JSX` namespace import, prefixing unused `const`/`let`/`var`/`function` declarations with `_`, and moving CSS `@import` rules after `@charset`.
- It does not install dependencies, infer arbitrary project/third-party imports, suppress diagnostics (`@ts-ignore`/`@ts-expect-error`), or claim that a build/test suite passed.
- A clean typecheck is evidence only for the resolved TypeScript project configuration(s).

## Release Gate

Require typecheck and the transactional safety tests to pass. Treat path-escape rejection, byte-exact rollback, solution-style `tsconfig.json` expansion, and checker-error propagation as mandatory behavior.

## References

- [Executable](scripts/check_problems.ts)
- [Transactional contract](rules/engineering-spec.md)
