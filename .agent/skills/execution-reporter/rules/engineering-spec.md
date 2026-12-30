---
title: Execution Progress and Reporting Gate
kind: process
impact: standard
tags: [execution, reporting, status, audit-trail, release-gate]
applies_to: [execution-reporter]
last_reviewed: "2026-12-30"
sources:
  - title: OpenTelemetry Logging Specification
    url: https://opentelemetry.io/docs/specs/otel/
  - title: NIST SP 800-92 Guide to Computer Security Log Management
    url: https://csrc.nist.gov/publications/detail/sp/800-92/final
---

# Execution Progress and Reporting Gate

## Preconditions

- Capture observed `resolver_mode`, resolved `effort`, selected (`full` vs `on_failure`) and skipped skills, `verifier_status`, workstream `owned_paths`, executed commands, and changed files from actual run output.
- Confirm the canonical v5.1 5-state verification taxonomy (`passed`, `failed`, `skipped`, `error`, `timeout`) and structured skip reasons (`skipped/not_configured`, `skipped/condition_not_met`, `skipped/effort_below_minimum`, `skipped/not_applicable`).
- Identify prohibited data classes (credentials, tokens, private payloads, unredacted PII) that must be redacted prior to emission.

## Procedure

1. Record `resolver_mode`, resolved `effort`, actually read `full` skills, executed `on_failure` lazy verifiers, and every skipped route with its exact reason (`condition_not_met` or `effort_below_minimum`).
2. Distinguish inner-loop iteration checks from outer-loop repository gates, preserving exact exit semantics (`0` = all executed required checks passed with optional skips visible; `1` = defect found; `2` = configuration error, missing required route/checker, spawn error, timeout, or zero applicable executable checks).
3. Account for every workstream's `owned_paths` / `worktree`, modified files, preserved unrelated edits, and Independent Read-Only Verifier status (`VERIFIED`, `REJECTED`, or `single_agent_cold_diff`); mark UI/visual claims verified only when backed by direct browser/DOM/visual inspection or a deterministic static audit.
4. Emit the compact 3-line Evidence-Bound Execution Receipt (`execution-protocol.md §8`) strictly post-execution, never fabricating unread skills, `L0–L3` labels, or `INIT → RUNNING` headers.
5. Append the 1-line `📝 Candidate Lesson:` badge for non-mutating verified lessons, or `📚 Learned: [<SIG-ID>]` strictly after `knowledge.ts capture --input - --apply`, `compile`, and `knowledge-linter` all exit `0`. Omit the knowledge line when no reusable lesson emerged.

## Rollback

Mark the affected check or phase as `failed`, `error`, or `timeout` and retain redacted diagnostics whenever verification fails or an unexpected operational fault occurs. Never emit a `passed` verdict, `VERIFIED` receipt, or readiness claim while any required route, workstream, or gate remains unresolved.

## Exit Gate

Pass when the completion report opens or closes with an accurate 3-line Evidence-Bound Execution Receipt (when applicable), includes all required v5.1 audit fields (`resolver_mode`, `effort`, `verifier_status`, selected/skipped skills, workstream ownership, executed commands, changed files, 5-state verification evidence, rollback actions, Candidate Lessons/Learned badge, and residual risk), leaks zero sensitive data, and reflects observed ground truth with fail-closed accuracy.
