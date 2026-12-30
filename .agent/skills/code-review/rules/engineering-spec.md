---
title: Risk-Prioritized Code Review Gate
summary: Enforce read-only diff inspection with caller/schema context, strict BLOCKING/SUGGESTION/NIT/QUESTION taxonomy, concrete failure-scenario proof, security/migration escalation, and anti-LGTM exit reporting.
kind: process
impact: high
tags: [code-review, quality, security, regressions, release-gate]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: Google Engineering Practices Code Reviewer Guide
    url: https://google.github.io/eng-practices/review/reviewer/
  - title: OWASP Top 10 Web Application Security Risks
    url: https://owasp.org/www-project-top-ten/
---

# Risk-Prioritized Code Review Gate

## Preconditions

- Confirm base ref, full changed file list, intended behavior, backward-compatibility constraints, and applicable checks.
- Read surrounding callers, types, schemas, migrations, and tests so diff hunks are never judged in isolation.
- Maintain strict read-only posture during a review-only pass—never silently mutate workspace files.

## Procedure

1. Audit changed trust boundaries in strict risk order: **Correctness & Security** (logic/boundary bugs, authn/authz bypasses, injection, secret leaks, unvalidated input) → **Data & Contract Integrity** (breaking schemas/APIs, locking/irreversible migrations, partial writes) → **Concurrency & Failure Modes** (races, TOCTOU, missing timeouts/idempotency, swallowed exceptions, resource leaks) → **Maintainability & Tests**.
2. Tag every finding using the canonical taxonomy:
   - `BLOCKING` (Critical/High — merges halted until resolved): defect, vulnerability, data loss, unapproved contract break, missing critical failure-path test, or failing required gate.
   - `SUGGESTION` (Medium — non-blocking): concrete improvement to resilience, performance, or clarity.
   - `NIT` (Low — non-blocking): minor naming or formatting polish.
   - `QUESTION` (Conditional — blocks only when high risk remains unverified): unclear invariant or hidden caller assumption.
3. Require every finding to include exact `file:line`, a **concrete failure scenario** (triggering input, state, or race and resulting impact), and a minimal fix direction—reject vague remarks like "looks fragile".
4. Escalate touched authentication, cryptography, untrusted input parsing, or destructive DDL/migrations to `security-scanner`, `auth-patterns`, or `data-modeler` / `code-constitution` before approval.
5. Verify tests exercise new branches and negative/error paths rather than tautological or skipped assertions.

## Rollback

Review is read-only. If a review mistakenly approved a defect or missed a migration/security risk, revoke approval immediately, flag the `BLOCKING` finding with reproduction proof, and request a scoped fix or revert before merge.

## Exit Gate

Approve only when `BLOCKING === 0`, all high-risk `QUESTION` items are verified, required automated checks executed and passed, and security/migration escalations are cleared. Even with zero defects, emit an explicit review summary naming inspected surfaces, checks verified, and any unverified areas or residual test gaps—never post a bare "LGTM".
