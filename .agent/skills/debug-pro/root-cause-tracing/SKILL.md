---
name: "Root Cause Tracing"
description: "Backward tracing workflow for locating the first incorrect state transition that caused a visible failure. Use when a symptom appears far from its origin. Do not use when no reproducible evidence exists yet."
metadata:
  id: "debug-pro/root-cause-tracing"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["trace root cause","find polluter","call chain","first bad state"]
  negative_triggers: ["no reproduction","feature planning","design critique"]
  coordinates_with: ["debug-pro","test-architect","observability"]
  capabilities: ["trace data and control flow","isolate the earliest invariant violation","verify the causal fix"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Root Cause Tracing

Trace failures backward through the call and data chain to the earliest bad state transition—then fix the producer, never just the downstream crash site.

## Precondition & Trigger

Require a reproducible symptom first (if none exists, start in [../SKILL.md](../SKILL.md) Phase 1). Use backward tracing when failures erupt deep inside utilities/I/O, stack traces span multiple layers, or tests pollute shared files/state.

## Backward Tracing Protocol

```text
Symptom -> Immediate Cause -> Direct Caller -> Upstream Producer -> Original Trigger (Fix Here)
```

1. **Pin the symptom**: capture exact error, bad value, and `file:line`.
2. **Find immediate cause**: inspect the operation executing with invalid state (e.g., `execFile('git', ['init'], { cwd: '' })` defaulting to `process.cwd()`).
3. **Walk one frame up**: identify the direct caller and where the bad argument or state came from.
4. **Keep stepping upstream**: follow callers, factories, lifecycle hooks, and async boundaries to the **first** point valid state turned invalid (e.g., reading `context.tempDir` before `beforeEach` ran).
5. **Fix at the origin**: make the trigger fail fast or initialize safely, then harden downstream layers with [../defense-in-depth/SKILL.md](../defense-in-depth/SKILL.md).

## Instrumentation Rules

When static inspection stalls across async boundaries or test runners, add temporary pre-execution probes:

```typescript
console.error('TRACE target-op', {
  targetDir, cwd: process.cwd(), nodeEnv: process.env.NODE_ENV, stack: new Error().stack,
});
```

- **Log before the operation**: after a crash or side effect, crucial state may be overwritten.
- **Use `console.error` in tests**: application loggers are frequently suppressed or mocked by runners.
- **Redact & clean up**: strip secrets/PII from trace payloads and remove temporary probes before completion.

## Isolating Test Pollution (`find-polluter.ts` / `find-polluter.sh`)

To pinpoint which test creates unwanted files or directories during a suite run, bisect sequentially with the cross-platform TypeScript runner [scripts/find-polluter.ts](scripts/find-polluter.ts) (Windows, macOS, Linux; zero external dependencies):

```bash
node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts '<unwanted-path>' '<test-glob-or-files>'
# Example:
node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts '.git' 'src/**/*.test.ts'
```

On POSIX/Git Bash shells, [find-polluter.sh](find-polluter.sh) provides the bash equivalent (`./find-polluter.sh '<unwanted-path>' '<test-glob-pattern>'`). Both run matched test files one by one and stop at the first file that produces `<unwanted-path>`. Mirror the same one-by-one loop with a state check for in-memory or DB pollution.

## Anti-Patterns

- Adding `if (!x) return;` at the leaf function while upstream callers keep emitting corrupt state.
- Stopping at the first plausible caller without proving the original bad transition.

## Related Resources

- [scripts/find-polluter.ts](scripts/find-polluter.ts) — Cross-platform Node/TypeScript sequential test bisection runner.
- [find-polluter.sh](find-polluter.sh) — Bash sequential test bisection script for POSIX shells.
- [../defense-in-depth/SKILL.md](../defense-in-depth/SKILL.md) — Layer validation after fixing the source.
- [../verification-before-completion/SKILL.md](../verification-before-completion/SKILL.md) — Verify the causal fix with Red-Green proof.
- [../SKILL.md](../SKILL.md) — Parent 4-phase debugging workflow.
- [../rules/production-gates.md](../rules/production-gates.md) — Rollback and verification gates.
