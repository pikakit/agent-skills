---
name: "Defense-in-Depth Validation"
description: "Layered validation guidance for preventing invalid state from crossing trust and ownership boundaries. Use after tracing a defect to malformed or unsafe data. Do not use as a substitute for root-cause analysis."
metadata:
  id: "debug-pro/defense-in-depth"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["defense in depth","validation layers","invalid state","trust boundary"]
  negative_triggers: ["unknown root cause","visual regression","performance-only issue"]
  coordinates_with: ["debug-pro","security-scanner","test-architect"]
  capabilities: ["map validation boundaries","place complementary controls","verify bypass resistance"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Defense-in-Depth Validation

Validate at every layer invalid data traverses so a defect class becomes structurally impossible—not merely patched on one call path.

## Precondition

Apply **after** locating the causal origin via [../root-cause-tracing/SKILL.md](../root-cause-tracing/SKILL.md). Layering checks around an unexplained bug hides symptoms without fixing the producer.

## Why Single-Point Validation Fails

- **Bypassed entry points**: internal callers, workers, CLI commands, and migrations skip outer API handlers.
- **Test mocks**: mocking the outer layer sends unvalidated values directly into inner domain logic.
- **Silent coercion**: fallbacks (`dir || process.cwd()`) turn empty inputs into destructive side effects.
- **Context hazards**: inputs valid in production can corrupt the repo in test or local environments.

## The 4 Validation Layers

| Layer | Placement | Responsibility | Failure Action |
|---|---|---|---|
| **1. Entry Point** | API/CLI/public factory | Reject empty, malformed, or wrong-type input at trust boundary | Fail fast with field & reason |
| **2. Business Invariants** | Domain service / state transition | Re-assert preconditions before mutating state | Throw invariant error; never default |
| **3. Environment Guards** | FS, shell, DB, external sink | Block context-unsafe targets (e.g., writes outside `tmpdir` in tests, path traversal) | Abort before side effect runs |
| **4. Debug Instrumentation** | Immediately pre-sink | Log redacted context (`inputs`, resolved path, `cwd`, env, stack) | Preserve forensics if bypassed |

```typescript
// L1 Entry: reject bad input at boundary
if (!workingDir.trim() || !existsSync(workingDir)) throw new Error(`Invalid workingDir: ${workingDir}`);
// L2 Business: enforce domain invariant internally
if (!workspace.projectDir) throw new Error('workspace.projectDir invariant violated');
// L3 Environment: block unsafe test-mode side effects (path-boundary safe; avoids /tmp-evil prefix bypass)
const tmpRoot = resolve(tmpdir());
const rel = relative(tmpRoot, resolve(dir));
const isInsideTmp = rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
if (process.env.NODE_ENV === 'test' && !isInsideTmp) {
  throw new Error(`Refusing git init outside tmpdir in tests: ${dir}`);
}
// L4 Forensics: capture redacted pre-execution trail
logger.debug('git.init.pre', { dir: resolve(dir), cwd: process.cwd(), stack: new Error().stack });
```

## Protocol & Anti-Patterns

1. **Map every hop** from producer to sink and eliminate silent fallbacks (`|| ''`, `?? '.'`).
2. **Place distinct controls** at all four layers (avoid copy-pasting the same superficial check).
3. **Test bypass resistance**: bypass Layer 1 in a test and prove Layer 2 rejects bad state; prove Layer 3 blocks unsafe targets.
4. **Redact secrets/PII** from Layer 4 logs and error messages.
- **Avoid**: trusting compile-time types at runtime boundaries, swallowing invariant exceptions, or guarding without fixing the upstream trigger.

## Related Resources

- [../root-cause-tracing/SKILL.md](../root-cause-tracing/SKILL.md) — Trace the bad producer before layering defenses.
- [../verification-before-completion/SKILL.md](../verification-before-completion/SKILL.md) — Verify bypass-resistance tests freshly pass.
- [../SKILL.md](../SKILL.md) — Parent 4-phase debugging workflow.
- [../rules/production-gates.md](../rules/production-gates.md) — Rollback and release gate checklist.
