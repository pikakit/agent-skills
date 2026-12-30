---
id: stage
schema_version: 2.0.0
version: 5.1.0
description: Start, verify readiness, inspect status, or cleanly stop project-owned local preview servers across Windows, Linux, and macOS with persisted PID/port identity.
tier: domain
kind: modes
execution_mode: service
effort_profiles: [ quick ]
risk_tier: high
triggers:
  - start the local preview server
  - run the development server on localhost
  - check local preview status or logs
  - stop the owned dev server cleanly
  - stage the app locally to inspect in browser
negative_triggers:
  - deploy to production or public cloud
  - promote live to production
  - kill unrelated system processes
  - run static unit tests only
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: server-ops
      phases: [ start, verify, status, stop ]
      capabilities: [ service lifecycle planning ]
      entrypoint: auto-preview
  conditional:
    - id: shell-script
      phases: [ start, stop ]
      capabilities: [ safe command composition ]
      when: [ host_platform=linux, host_platform=macos ]
    - id: cicd-pipeline
      phases: [ start ]
      capabilities: [ pipeline-design ]
      when: [ docker=true ]
    - id: agent-browser
      phases: [ verify ]
      capabilities: [ interaction verification ]
      when: [ has_ui=true ]
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /stage - Local Preview

Execute one explicit local-service lifecycle mode (`start`, `verify`, `status`, or `stop`) using cross-platform `.agent/scripts/auto_preview.ts` (auto-binds `127.0.0.1` for Vite, Next.js, Wrangler, and Astro) without touching unrelated processes.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- stage --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `server-ops` [`auto-preview`]
- **Conditional:** `shell-script`, `cicd-pipeline`, `agent-browser`, `problem-checker` [`check`, lazy]

## Modes

- **start**: Resolve local dev/start command (auto-flagging `vite`, `next dev`, `wrangler dev`, `astro dev`), bind loopback, and launch via `auto-preview` (`--root`, `--format json`, `windowsHide: true`, persisted `processIdentity`). *(JIT load: `server-ops`)*
- **verify**: Confirm HTTP/TCP readiness on the stored loopback port via `auto-preview verify` and capture early-exit logs on failure. *(JIT load: `server-ops`)*
- **status**: Inspect `.pikakit-cache/preview.json` against live `processIdentity` and port reachability. *(JIT load: `server-ops`)*
- **stop**: Verify persisted `processIdentity`, terminate only the owned process tree, and confirm process exit. *(JIT load: `server-ops`)*

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Service lifecycle contract: persist PID, port, cwd, command, and process identity; bind loopback by default and stop only the verified owned process tree.
- Stop verifies persisted PID + StartTime `processIdentity` before terminating only the owned preview process tree.

## Completion Gate

- Selected mode (`start`, `verify`, `status`, or `stop`) completed with observed port/PID evidence.
- Local preview binds loopback (`127.0.0.1`/`localhost`) and never kills unverified PIDs.
- Exact URL, PID, and state/log paths are reported.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
