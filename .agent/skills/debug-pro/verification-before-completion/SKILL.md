---
name: "Verification Before Completion"
description: "Completion-gate guidance requiring fresh command output and behavior evidence before success claims. Use before reporting engineering work complete. Do not use as a replacement for selecting the correct test strategy."
metadata:
  id: "debug-pro/verification-before-completion"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["verify completion","proof before done","acceptance evidence","final validation"]
  negative_triggers: ["test strategy design","initial planning","unrelated status update"]
  coordinates_with: ["debug-pro","test-architect","execution-reporter"]
  capabilities: ["select final evidence","run bounded verification","report residual risk accurately"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Verification Before Completion

## The Iron Law

```text
NO COMPLETION, PASS, OR FIX CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

Verification commands must run **after the final edit**. Confidence, pre-edit runs, and partial checks never count as proof.

## 5-Step Completion Gate

1. **Identify**: name the exact command(s) proving each claim (repro, tests, typecheck, lint, build, policy audit).
2. **Execute fresh**: run full commands after the last file modification.
3. **Read completely**: check exit code, full output, pass/fail/skip counts, and stderr—never assume silence means success.
4. **Reconcile**: verify every requirement and failure path against observed results.
5. **Report accurately**: cite exact commands and outcomes; flag `unverified` or `not_configured` checks explicitly.

## Evidence Matrix

| Claim | Required Fresh Evidence | Insufficient / Rejected |
|---|---|---|
| Tests pass | Full suite command: exit 0 + explicit pass/fail/skip counts | Pre-edit run; single-test run for a suite claim; "should pass" |
| Build / typecheck passes | Compiler/build command: exit 0, 0 errors | Linter passing; IDE looking clean |
| Linter clean | Linter on affected/repo scope: exit 0, 0 errors | Formatter only; unverified auto-fix |
| Bug fixed | Original failing repro now passes + surrounding checks pass | Diff looks plausible; unrelated tests pass |
| Regression test works | **Red → Green** verified (fails without fix, passes with fix) | Test only ever observed passing |
| Sub-agent complete | Independent VCS diff review + fresh verification run | Trusting sub-agent's self-reported success |
| Requirements met | Line-by-line check against acceptance criteria | "Tests pass" alone |

## Banned Phrases (Stop and Run the Check)

- **Hedging**: `"should work"`, `"probably fixed"`, `"seems resolved"`, `"looks clean"`, `"likely passes"`.
- **Premature victory**: `"Done!"`, `"Fixed!"`, `"Ready to merge!"` written before verification finishes.
- **Invalid excuses**: `"one-line edit"`, `"docs/comments only"`, `"linter passed so build is fine"`, `"ran it before the last tweak"`, `"sub-agent checked it"`.

## Fail-Closed Contract

Missing tools, timeouts, non-zero exit codes, and ambiguous output are **failures or unverified states**, never passes. Report residual risk and skipped checks transparently.

## Related Resources

- [../SKILL.md](../SKILL.md) — Parent 4-phase debugging workflow (Phase 4 gate).
- [../root-cause-tracing/SKILL.md](../root-cause-tracing/SKILL.md) — Trace causal origin before verifying a fix.
- [../defense-in-depth/SKILL.md](../defense-in-depth/SKILL.md) — Harden boundaries before final checks.
- [../rules/production-gates.md](../rules/production-gates.md) — Rollback baseline and production exit gate.
