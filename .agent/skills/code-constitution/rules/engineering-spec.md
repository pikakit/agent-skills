---
title: Constitution Governance Review and Release Gate
summary: Run a fail-closed v5 governance review verifying blast radius, contract compatibility, data authority, ADR waivers, rollback readiness, and reproducible evidence.
kind: process
impact: high
tags: [governance, breaking-change, data-boundary, release-gate]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: NIST SP 800-53 Rev. 5 Security and Privacy Controls
    url: https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final
  - title: OWASP Software Assurance Maturity Model (SAMM)
    url: https://owasp.org/www-project-samm/
---

# Constitution Governance Review and Release Gate

## Preconditions

- Change scope, risk tier (`standard`, `high`, or `critical`), affected owners, and trust/data boundaries are explicitly stated.
- Backward-compatibility impact (API, CLI, persisted schemas, config formats) and an executable rollback plan are documented before high-risk changes proceed.
- Required pre-approval sign-off is obtained for destructive operations, security/auth policy edits, or intentional breaking changes.

## Procedure

1. **Precedence Check**: Confirm the change satisfies Tier 0 safety rules and Tier 1 constitutional invariants without weakening higher-priority controls for convenience.
2. **Data & Contract Boundary Audit**: Verify trust-boundary inputs are schema-validated, canonical writes remain server/storage-authoritative, append-only audit history is preserved, and speculative UI state is isolated.
3. **Compatibility & Migration Audit**: Confirm schema and public contract updates use backward-compatible expand-and-contract steps, or attach explicit breaking-change approval and migration notes.
4. **Exception Hygiene Audit**: Verify that zero undocumented waivers exist and that any approved deviation links to a tracked ADR with compensating controls, named owner, and expiry date.
5. **Fail-Closed Verification Run**: Execute applicable automated checks (typecheck, schema/lint audits, unit/integration tests, secret scan) and record exact commands and exit statuses. Report unavailable tools or skipped surfaces as explicit coverage gaps—never `PASS`.

## Rollback

Restore the prior stable commit or owned-scope checkpoint immediately if an invariant fails, tests regress, or authority boundaries are exceeded. Confirm post-rollback integrity with fresh verification output before re-attempting the change.

## Exit Gate

Pass when zero `critical` or `high` governance findings remain, rollback is verified executable, any breaking change or waiver has recorded ADR/owner approval, and all required automated checks pass cleanly with fresh evidence.
