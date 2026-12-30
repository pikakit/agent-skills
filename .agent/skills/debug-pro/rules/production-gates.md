---
"title": "Production verification gates"
"kind": "process"
"impact": "high"
"tags":
  - "verification"
  - "rollback"
  - "release-gate"
"applies_to":
  - "cross-platform"
"last_reviewed": "2026-12-30"
"sources":
  - "title": "Official verification guidance"
    "url": "https://nodejs.org/en/learn/getting-started/debugging"
---

# Production verification gates

## Preconditions

- Confirm the target platform, dependency versions, and verbatim reproduction from the repository.
- Capture the failing baseline (Red state) and define observable acceptance criteria before editing.
- Establish ownership boundaries so unrelated user edits remain untouched throughout diagnosis and repair.

## Procedure

1. Trace the causal producer and apply the smallest diff that resolves the root cause without weakening assertions or introducing silent fallbacks.
2. Run fast inner-loop checks targeting the failing reproduction (Red→Green proof) and affected boundary cases, capping repair loops at `max_iterations: 3` with a fresh falsifiable hypothesis or diagnostic delta on each retry.
3. Stop immediately (circuit breaker) if the identical error fingerprint recurs twice without root-cause progress or a repair introduces out-of-scope regressions.
4. Run outer-loop repository typecheck, tests, and applicable policy/security checks covering the changed surface, reporting exact 5-state outcomes (`passed`, `failed`, `skipped`, `error`, `timeout`); a missing required checker or error is exit `2`, never a pass.

## Rollback

Follow v5 honest, ownership-scoped rollback semantics:

- **Transactional Executables:** Automatic byte-exact rollback applies only to executables that capture owned pre-write snapshots (such as `problem-checker --fix`).
- **Manual Source Edits:** Never run destructive repository-wide Git reset, clean, or restore. Preserve all unrelated user changes and leave failed diffs inspectable for targeted repair or explicit user decision.

## Exit Gate

Finish only when required inner-loop and outer-loop checks execute and pass under fresh output, Red→Green recovery is reproduced, zero out-of-scope regressions remain, and skipped checks plus residual risks are reported explicitly.
