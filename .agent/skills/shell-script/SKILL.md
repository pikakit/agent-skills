---
name: shell-script
description: This skill should be used when the user asks to write, review, harden, or troubleshoot a Bash or POSIX shell script on Unix-like systems.
metadata:
  id: shell-script
  schema_version: "2.0.0"
  type: knowledge
  category: operations
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["write a Bash script", "harden a shell script", "debug a POSIX shell command", "review shell quoting"]
  negative_triggers: ["write a PowerShell script", "run an unspecified destructive command", "implement application logic in a shell script"]
  coordinates_with: [cicd-pipeline, server-ops, problem-checker]
  capabilities: ["shell portability review", "quoting and error handling", "safe command composition", "script verification"]
  platforms: [linux, macos]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Shell Script

Declare POSIX `#!/bin/sh` or Bash `#!/usr/bin/env bash` explicitly, harden quoting and argument boundaries, guard every destructive path, and verify scripts with `shellcheck` plus edge-case fixtures under the target interpreter.

## High-Signal Shell Invariants

- **Understand `set -euo pipefail` Traps**:
  - `local out=$(failing_cmd)` **masks** the exit code because `local` itself succeeds—always split: `local out; out="$(failing_cmd)"`.
  - `if my_func; then ...` disables `set -e` across the *entire* call stack inside `my_func`.
  - Under `pipefail`, `cmd | grep pattern` exits `1` when zero lines match—handle intentional no-match explicitly (`|| true` only on the specific command that may legally return 1).
  - Under `set -e`, `((count++))` exits `1` when `count` starts at `0` (evaluates to 0 = falsy)—use `count=$((count + 1))` or `((++count))`.
- **Safe Temp Resources & Traps**: Allocate with `mktemp` / `mktemp -d` (never hardcoded `/tmp/app.tmp`), register `trap cleanup EXIT`, and preserve the original exit status inside `cleanup`.
- **Quoting & Option Terminators**: Double-quote every expansion (`"$var"`, `"${args[@]}"`), pass `--` before user-controlled filenames (`rm -- "$file"`), use Bash arrays for argument vectors, and never use `eval` or parse `ls` output.
- **macOS BSD vs. GNU Portability**: Never assume GNU flags on macOS:
  - `sed -i` (GNU) vs. `sed -i ''` (BSD)—use a temp file + `mv` for portable in-place edits.
  - `date -d` (GNU) vs. `date -v`/`-j` (BSD); `xargs -r` (GNU) vs. BSD `xargs`; macOS ships Bash 3.2 (no `declare -A`, no `mapfile`/`readarray`, no `|&`).

## Workflow

1. Fix target interpreter (`sh` vs. Bash version), supported OSes (Linux/macOS), inputs, and side effects.
2. Validate arguments, required binaries (`command -v`), and allowed root paths before mutating anything.
3. Build commands with quoted variables, Bash arrays, `mktemp`, and idempotent `EXIT` cleanup traps.
4. Run `bash -n`/`sh -n` and `shellcheck` (when installed), then test fixtures with spaces, leading dashes (`-file`), empty strings, newlines, and `SIGINT`.

## LLM Red Flags

- Writing `local result=$(cmd)` or `((i++))` under `set -e` (silently masks failure or crashes at zero).
- Using unquoted `$file` / `$@` expansions, `for f in $(ls ...)`, or `eval "$cmd"` (word-splitting, globbing, and command injection bugs).
- Calling GNU-only `sed -i`, `date -d`, `readlink -f`, or Bash 4+ `declare -A` in scripts advertised as macOS-compatible.
- Writing predictable `/tmp/script.log` temp files without `mktemp` or leaving temp dirs/background PIDs orphaned on `Ctrl-C`.
- Running `rm -rf "${DIR:?}/..."` without validating `DIR` is non-empty and confined to an expected root.
- Passing secrets on command lines where `ps` exposes them instead of stdin, file descriptors, or restricted files.

## Boundaries & Resources

Route Windows PowerShell work to platform-specific tooling, CI pipeline design to `cicd-pipeline`, and host lifecycle to `server-ops`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Portability, quoting, trap/rollback safety, and verification exit gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
