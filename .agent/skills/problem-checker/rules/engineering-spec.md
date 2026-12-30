---
title: Transactional diagnostic gate
kind: process
impact: critical
tags: [typescript, diagnostics, rollback]
applies_to: [typescript-projects, automated-fixes]
last_reviewed: "2026-12-30"
sources:
  - title: TypeScript compiler options
    url: https://www.typescriptlang.org/tsconfig/
  - title: Node.js child process API
    url: https://nodejs.org/api/child_process.html
---

# Transactional Diagnostic Gate

## Preconditions

- Resolve a real project directory and its local TypeScript compiler.
- When `tsconfig.json` is absent, report `SKIPPED` (`SKIPPED (not_configured):` in text mode) rather than fabricating a clean pass.
- When `tsconfig.json` is solution-style (`files: []` with non-empty `references`), expand referenced configs into read-only `-p <refConfig>` checks instead of running bare `tsc --noEmit` on zero files.
- Capture the baseline diagnostic set before any write.
- Normalize each diagnostic fingerprint from project-relative file, diagnostic code, and message. Do not depend on line numbers.
- Snapshot the exact bytes of every file selected for a fix cycle.

## Procedure

1. Execute the compiler through `process.execPath` with an argument array (`--noEmit --pretty false -p <config>`) and `shell: false`.
2. Classify a completed compiler run with diagnostics as `BLOCKED`; classify missing `tsconfig.json` as `SKIPPED`; classify spawn, timeout, invalid CLI flags, and unusable output failures as `ERROR`.
3. Reject every diagnostic path that resolves outside the project root.
4. Apply only recognized, deterministic local transformations (known React/Next.js imports, React `JSX` namespace import, `_` prefix for unused declarations, CSS `@import` ordering after `@charset`) for at most `MAX_CYCLES = 3` cycles.
5. Re-run the same checker after each cycle.
6. Keep a cycle only when the checker completes, diagnostic count strictly decreases, and the new fingerprint set adds no regression.

The gate must preserve captured stdout and stderr for diagnosis while redacting any credential-like values before external reporting.

## Rollback

Restore every snapshot byte-for-byte when a write fails, a new diagnostic fingerprint appears, diagnostics fail to decrease, or the verification checker returns `ERROR`. A partial rollback is a failed operation and must return exit `2`.

## Exit Gate

- Exit `0` only when the final check is `CLEAN` or `SKIPPED` (`not_configured`).
- Exit `1` when a valid check completes with `BLOCKED` diagnostics.
- Exit `2` for invalid CLI flags/configuration, spawn/read/write/rollback failure, timeout, or an indeterminate checker result.
- Verify transactional behavior with tests for a retained improvement, byte-exact regression rollback, root escape rejection, solution-style config checks, and checker failure.
