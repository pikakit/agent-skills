---
name: "debug-pro"
description: "Systematic software debugging through reproduction, evidence, root-cause tracing, and regression verification. Use for unexplained failures or flaky behavior. Do not use for feature design without a failure to diagnose."
metadata:
  id: "debug-pro"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["debug failure","root cause","flaky test","unexpected behavior","regression"]
  negative_triggers: ["new feature design","code style review","visual design only"]
  coordinates_with: ["problem-checker","test-architect","observability"]
  capabilities: ["form falsifiable hypotheses","trace failures to origin","verify fixes against regressions"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Debug Pro

Diagnose failures, regressions, and flakes through strict phase discipline. No speculative patches, no symptom masking, and no fix claims without fresh evidence.

## Intake Baseline

Gather these from code, logs, and git history first; ask the user only for details that cannot be observed locally:
- **Exact signal**: verbatim error, stack trace, exit code, or failing assertion.
- **Repro**: minimal command/payload (for flakes: trigger rate and preconditions).
- **Delta & env**: expected vs. actual behavior, runtime/OS versions, recent commits/config diffs.

## Strict 4-Phase Methodology

Advance only when the current phase's exit gate is satisfied:

1. **Reproduce**: Build the smallest deterministic repro and capture failing output verbatim. For flakes, log frequency, timing, and shared state instead of guessing.
2. **Isolate**: Test one falsifiable hypothesis at a time—define confirming vs. disconfirming evidence first:
   - Regression window: `git bisect start`, `git log --oneline -20`, `git blame`.
   - Deep-stack symptom: trace backward via [root-cause-tracing/SKILL.md](root-cause-tracing/SKILL.md).
   - Test/file pollution: bisect tests via [root-cause-tracing/find-polluter.sh](root-cause-tracing/find-polluter.sh) *(requires bash / Git Bash on Windows)*.
   - Complex flow: binary-halve inputs, isolate one test, remove unrelated state.
3. **Understand (5 Whys)**: Ask "why?" down the causal chain until the root cause explains **all** symptoms. Separate observed facts from hypotheses; if falsified, return to Phase 2.
4. **Fix & Verify**: Patch the causal producer, not the leaf crash site. Layer guards via [defense-in-depth/SKILL.md](defense-in-depth/SKILL.md), add a **Red → Green** regression test, and pass [verification-before-completion/SKILL.md](verification-before-completion/SKILL.md) plus [rules/production-gates.md](rules/production-gates.md).

## Phase Transitions

```text
REPRODUCE  -> ISOLATE     [repro captured verbatim]
ISOLATE    -> UNDERSTAND  [failing boundary/producer narrowed]
UNDERSTAND -> FIX_VERIFY  [root cause explains all symptoms]
UNDERSTAND -> ISOLATE     [hypothesis disproven]
FIX_VERIFY -> REPRODUCE   [verification failed or regression appeared]
ANY_PHASE  -> REPRODUCE   [red flag triggered]
```

## 5 Red Flags (Mandatory Return to Phase 1)

| Red Flag | Why It Fails |
|---|---|
| "Quick fix for now, investigate later" | Masks the defect while the broken producer persists |
| "Let's try changing X and see" | Shotgun edits break causality and add regressions |
| "It's probably X, let me patch that" | Unverified guess treated as root cause |
| "Should work now / seems fixed" | Speculation instead of fresh execution output |
| "Existing tests pass, we're done" | Unrelated passing tests do not prove the defect path |

## Boundaries & Routing

Route test-suite architecture to `test-architect`, non-bug diff review to `code-review`, static diagnostic sweeps to `problem-checker`, and telemetry setup to `observability`.

| Resource | When to Load |
|---|---|
| [root-cause-tracing/SKILL.md](root-cause-tracing/SKILL.md) | Symptom fires far downstream from its bad producer |
| [root-cause-tracing/find-polluter.sh](root-cause-tracing/find-polluter.sh) | Unknown test creates unwanted files or state *(requires bash / Git Bash on Windows)* |
| [defense-in-depth/SKILL.md](defense-in-depth/SKILL.md) | After root cause is proven; block invalid state across layers |
| [verification-before-completion/SKILL.md](verification-before-completion/SKILL.md) | Before any completion claim; enforce fresh evidence |
| [rules/production-gates.md](rules/production-gates.md) | Rollback baseline and release exit gate |
| [AGENTS.md](AGENTS.md) | Compiled mandatory rule index |
