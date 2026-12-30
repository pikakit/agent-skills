---
title: Governance Violation Response and Exception Protocol
summary: Handle governance violations fail-closed by risk tier, require evidence-backed expiring ADRs for deliberate waivers, and execute ownership-scoped honest rollback.
kind: process
impact: high
tags: [governance, incident-response, exceptions, rollback, adr]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: NIST SP 800-61 Rev. 3 Incident Response Recommendations
    url: https://csrc.nist.gov/pubs/sp/800/61/r3/final
  - title: SLSA Specification v1.0 Principles
    url: https://slsa.dev/spec/v1.0/principles
  - title: GitHub Docs — About Code Owners
    url: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
---

# Governance Violation Response and Exception Protocol

## Preconditions

- Identify the exact violated rule or invariant, affected files/services, blast radius, and whether the breach is pre-merge or already live.
- Determine whether the issue is an accidental defect (remediate or revert) or a genuine technical constraint requiring a formal exception waiver.
- Confirm owned files and concurrent workspace activity before touching git history or reverting changes.

## Procedure

1. **Fail Closed Immediately**: Halt merge, deployment, or automated progression as soon as a `critical` or `high` invariant violation, missing required check, or tool error occurs. Never translate `ERROR` or `INCOMPLETE` into `PASS`.
2. **Classify by Risk Tier and Approval Authority**:
   - **`critical`** (data corruption, authz bypass, destructive unapproved mutation, silent history overwrite): stop rollout immediately, contain/revert, and require repository owner plus security/architecture sign-off before resuming.
   - **`high`** (unreviewed breaking contract, missing rollback path, bypassed release gate): block merge until remediated or formally waived by the owning technical lead.
   - **`standard`** (missing documentation evidence, non-breaking hygiene gap): fix in the same change set or record a tracked follow-up issue.
3. **Require an Evidence-Backed ADR for Any Deliberate Waiver**: Never allow silent or indefinite "temporary" exceptions. Any approved waiver must be recorded in an Architecture Decision Record (or tracked exception register) specifying:
   - Governing rule ID and exact bounded scope (files/endpoints/components)
   - Reproducible technical evidence explaining why strict compliance is infeasible now
   - Compensating controls mitigating the residual risk
   - Named approver/owner and a concrete expiry date or removal trigger
4. **Harden Against Recurrence**: Convert every root cause into a durable automated control—schema constraint, audit script rule, CI check, or regression test—rather than relying on human memory.

## Rollback

Execute **ownership-scoped honest rollback**:

- Revert only the offending files or commits within owned scope (`git revert` on shared branches or targeted restoration on local changes); never run destructive broad resets that discard unrelated work.
- State clearly what was reverted, what side effects could not be automatically undone (e.g., emitted webhooks, sent notifications, or irreversible schema drops), and the exact compensating steps required.
- Re-run verification gates after rollback to confirm baseline health.

## Exit Gate

Pass when the violation is contained or reverted, root cause and affected boundaries are recorded, every active exception has an evidence-backed ADR with owner and expiry, and at least one automated regression guard prevents recurrence.
