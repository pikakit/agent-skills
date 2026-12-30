---
title: Shell Script Safety Gate
summary: Enforce explicit interpreter targets, strict-mode pitfall guards, full quoting and Bash arrays, mktemp plus EXIT traps, BSD/GNU portability checks, shellcheck linting, and validated destructive roots.
kind: process
impact: high
tags: [shell, bash, posix, shellcheck, safety]
applies_to: [shell-script]
last_reviewed: "2026-12-30"
sources:
  - title: GNU Bash Reference Manual
    url: https://www.gnu.org/software/bash/manual/bash.html
  - title: POSIX.1-2024 Shell Command Language
    url: https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html
  - title: ShellCheck Static Analysis Wiki
    url: https://www.shellcheck.net/wiki/
  - title: Google Shell Style Guide
    url: https://google.github.io/styleguide/shellguide.html
---

# Shell Script Safety Gate

## Preconditions

- Declare the exact interpreter (`#!/bin/sh` or `#!/usr/bin/env bash` with minimum Bash version) and target OSes (Linux GNU vs. macOS BSD).
- Define inputs, outputs, required binaries, privileges, and every mutating or destructive side effect.
- Prepare edge-case test fixtures covering empty strings, spaces, glob metacharacters, leading dashes (`-name`), newlines, and `SIGINT`/`SIGTERM` interruption.

## Procedure

1. Validate arguments, environment variables, and required tools (`command -v`) before any filesystem or network mutation.
2. Double-quote all expansions (`"$var"`, `"${arr[@]}"`), separate options with `--`, use Bash arrays for dynamic argv vectors, and prohibit `eval`, parsing `ls`, predictable `/tmp` paths, and secrets in process argv.
3. Guard `set -euo pipefail` edge cases: split `local v; v="$(cmd)"` so exit codes are not masked, avoid `((count++))` from zero under `set -e`, and handle intentional non-zero exits (such as `grep` no-match) explicitly.
4. Ensure Linux/macOS portability when both are declared (avoid GNU-only `sed -i`, `date -d`, `xargs -r`, and Bash 4+ features on macOS default Bash 3.2).
5. Allocate scratch storage via `mktemp` / `mktemp -d`, register an idempotent `trap cleanup EXIT` that preserves the original exit code, and validate every destructive target against an explicit non-empty allowed root.
6. Run interpreter syntax checks (`sh -n` / `bash -n`), `shellcheck` where installed, and fixture tests under the declared interpreter.

## Rollback

Restore mutated files from verified backups, terminate only child PIDs explicitly recorded by the script, and delete only `mktemp`-allocated paths tracked by the cleanup trap. Never derive cleanup targets from unvalidated command output.

## Exit Gate

Pass only when syntax checks, `shellcheck` (if installed), and edge-case fixtures succeed under the declared interpreter, failures exit non-zero, `EXIT`/`INT` cleanup succeeds without side effects, and no secret or unvalidated path appears in output or destructive commands.
