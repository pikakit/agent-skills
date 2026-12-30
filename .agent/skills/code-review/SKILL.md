---
name: "code-review"
description: "Risk-prioritized code review for correctness, security, maintainability, tests, and regressions. Use to review a diff or pull request. Do not use when the primary request is to implement the change."
metadata:
  id: "code-review"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["code review","review diff","review pull request","find regressions"]
  negative_triggers: ["implement feature","write code from scratch","visual design critique"]
  coordinates_with: ["code-craft","security-scanner","test-architect"]
  capabilities: ["identify actionable defects","rank findings by impact","assess test coverage and residual risk"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Code Review

Deliver risk-prioritized, findings-first diff reviews. Catch defects that break users, data, or security before style preferences—and never mutate workspace files during a review-only pass.

## Preparation

1. Confirm review base, changed files, intended behavior, and compatibility requirements.
2. Read surrounding callers, schemas, and tests—never judge diff hunks in isolation.
3. Map trust boundaries touched by the change (input, auth, persistence, shell, network, filesystem).

## Risk-Prioritized Review Order

Inspect strictly in this order:
1. **Correctness & Security**: logic bugs, null/empty/off-by-one crashes, authn/authz bypasses, injection (SQL/XSS/command/path traversal), secret leaks, unvalidated input, unsafe deserialization.
2. **Data & Contract Integrity**: breaking API/schema/type changes, locking or non-reversible migrations, non-atomic partial writes, precision/timezone/encoding loss.
3. **Concurrency & Failure Modes**: races, TOCTOU, missing timeouts/idempotency/cancellation, swallowed errors or unhandled rejections, resource leaks, N+1 queries, unbounded loops/memory.
4. **Maintainability & Tests**: missing tests for new branches and failure paths, flaky or implementation-coupled assertions, dead code, unnecessary abstraction, unclear invariants.

## Blocking vs. Non-Blocking Taxonomy

| Tag | Severity | Blocks Merge? | Criteria |
|---|---|---|---|
| `BLOCKING` | Critical / High | **Yes** | Correctness bug, security flaw, data loss, unauthorized contract break, missing critical test, failing gate |
| `SUGGESTION` | Medium | No | Clear improvement to resilience, performance, or maintainability |
| `NIT` | Low | No | Minor naming/readability polish—label explicitly so it never stalls merge |
| `QUESTION` | Clarification | Conditional | Unclear invariant or hidden dependency (blocks only if high risk stays unverified) |

**Merge gate**: approve only when `BLOCKING === 0`, required checks pass, and high-risk `QUESTION` items are resolved.

## Actionable Feedback Format

Lead with highest-severity findings first. Every finding must state:
1. **Tag & location**: `[BLOCKING] path/to/file.ts:42`
2. **Concrete failure scenario**: exact input, state, or race that fails and its impact.
3. **Minimal remedy**: concise fix direction or patch sketch.

If zero defects are found, state explicitly what was reviewed, which checks ran, and any unverified surfaces or test gaps—never post a blind "LGTM".

## Anti-Patterns

- Nitpicking formatting before checking correctness, security, and failure modes.
- Vague remarks ("feels fragile") without a concrete trigger or fix.
- Approving diffs with unverified migrations, skipped tests, or silent `catch` blocks.

## Boundaries & Resources

Route implementation edits to `code-craft`, deep security audits to `security-scanner`, test architecture to `test-architect`, and breaking-change governance to `code-constitution`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Severity taxonomy, concrete failure-scenario proof, security/migration escalation, and anti-"LGTM" exit gate.
- [AGENTS.md](AGENTS.md) — Compiled mandatory rule index.
