---
name: execution-reporter
description: This skill should be used when the user asks to report task progress, summarize agent routing, explain validation status, or produce an auditable execution result.
metadata:
  id: execution-reporter
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: standard
  version: "5.1.0"
  author: pikakit
  triggers: ["report task progress", "summarize agent routing", "explain validation status", "produce an execution report"]
  negative_triggers: ["execute a task", "select a specialist agent", "diagnose a code failure"]
  coordinates_with: [lifecycle-orchestrator, smart-router, problem-checker]
  capabilities: ["progress reporting", "result summarization", "validation evidence formatting"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Execution Reporter

Report observed execution state, skill resolution, and verification evidence under the v5.1 fail-closed reporting contract using a scannable **Evidence-Bound Execution Receipt** without fabricating progress, checks, or readiness.

## Evidence-Bound Execution Receipt (3 Lines + Optional Knowledge Line)

Emit once at the end of completed `mutation`, `verification`, `service`, `deployment`, or multi-step workflow runs (omit on plain Q&A and `--format json` output):

```text
[⚡PikaKit] /<workflow> (<effort>) · resolver: <resolver_mode>
├─ Skills: <actually-read full skills> (+<N> lazy verifiers; <M> skipped)
└─ Checks: <P> passed, <F> failed, <S> skipped (<reason>) · <K> files changed [· verifier: <VERIFIED|REJECTED|single_agent_cold_diff>]
```

Append one knowledge line **only** when a verified, reusable project lesson emerged:
- Default (non-mutating): `📝 Candidate Lesson: <concise verified claim> — run /knowledge capture to persist`
- Persisted (only after `knowledge.ts capture --apply`, `compile`, and `knowledge-linter` all exit `0`): `📚 Learned: [<SIG-ID>] — .agent/knowledge/signals/<SIG-ID>.md (secret-scan clean, lint passed)`

**Anti-Theater Invariants:** Never emit speculative `INIT → RUNNING` headers or arbitrary `L0–L3` labels; list only skills actually read or executed; never collapse `skipped`/`error`/`timeout` into `passed`; never emit `📚 Learned:` without exit `0` CLI proof.

## Verification Status Taxonomy

Classify every check strictly using the canonical 5-state taxonomy:

- `passed`: executed and satisfied its contract (exit `0`).
- `failed`: executed and found a defect (exit `1`).
- `skipped`: optional or inapplicable check did not run, always qualified with a concrete reason (`skipped/not_configured`, `skipped/condition_not_met`, `skipped/effort_below_minimum`, or `skipped/not_applicable`).
- `error`: configuration error, missing required route/checker, spawn error, or zero applicable executable checks in a mutating/validation workflow (exit `2`).
- `timeout`: bounded operation exceeded its deadline (exit `2`).

## Required Audit Fields

Include every applicable v5.1 field in the completion summary:

- `resolver_mode` and resolved `effort` (`quick`, `standard`, or `deep`).
- Selected skills (`load_mode: full` vs `on_failure`) and skipped skills (`condition_not_met` / `effort_below_minimum`).
- Workstream `owned_paths` / `worktree` merge order and `verifier_status` (`VERIFIED`, `REJECTED`, `single_agent_cold_diff`, or `not_required`).
- Executed inner-loop and outer-loop commands with exit codes and changed files.
- Transactional rollback actions (or preserved inspectable diffs) and residual risk.

## Boundaries

Redact credentials, tokens, private payloads, and sensitive paths before emission. Reporting never mutates task state or `.agent/knowledge/`. Read [rules/engineering-spec.md](rules/engineering-spec.md) for the v5.1 reporting gate.
