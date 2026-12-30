---
title: Governance Authority and Execution Precedence
summary: Resolve rule conflicts via strict precedence (safety > invariants > workflow/ADR > skill > style) and separate pre-approval stops from bounded post-approval execution.
kind: decision
impact: critical
tags: [governance, authority, precedence, execution-mode]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: NIST SP 800-53 Rev. 5 Security and Privacy Controls
    url: https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final
  - title: OWASP Software Assurance Maturity Model (SAMM)
    url: https://owasp.org/www-project-samm/
  - title: GitHub Docs — About Protected Branches
    url: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
---

# Governance Authority and Execution Precedence

## Decision

Resolve every rule, design, or autonomy conflict using a strict five-tier precedence ladder—never allowing a lower tier to silently weaken a higher tier:

1. **Tier 0 — Workspace & Platform Safety (`GEMINI.md`, access controls, security boundaries)**: Prohibits unapproved destructive operations, secret exfiltration, and access-control bypasses. Non-overridable.
2. **Tier 1 — Constitutional Invariants (`code-constitution`)**: Protects authoritative data truth, append-only audit history, explicit contract boundaries, fail-closed verification, and honest rollback.
3. **Tier 2 — Active Workflow Contracts & Accepted ADRs**: Defines phase gates, risk classifications, and repository-specific architecture decisions.
4. **Tier 3 — Domain Skill Rules (`rules/*.md`)**: Governs stack- and domain-specific engineering practices (framework APIs, security hygiene, performance budgets).
5. **Tier 4 — Local Style & Convenience Preferences**: Formatting, naming ergonomics, and optional refactors.

Apply two distinct execution modes instead of conflating safety with paralysis:

| Mode | Trigger | Required Behavior |
|---|---|---|
| **Pre-Approval Hard Stop** | Destructive file/data removal, unapproved breaking API/schema change, auth/security policy change, config/build overhaul, or scope expansion | **STOP**. Explain concrete blast radius, compatibility impact, and rollback path; wait for explicit approval. Ambiguity equals `NO`. |
| **Post-Approval Bounded Continuous Execution** | User explicitly approved the plan, change set, or scoped task | Execute continuously across owned files, resolve mechanical lint/type/test defects, and run all verifiers without asking redundant mid-task permissions. Stop only on blocking errors, safety violations, or unapproved scope escapes. |

## Use When

- Two skills, workflows, or reviewer preferences conflict on how to ship a change.
- Assessing whether an agent must stop for explicit human sign-off or continue executing an approved plan.
- Designing branch protection, CODEOWNERS, and risk-tiered merge gates for high-impact repositories.

## Avoid When

- Applying routine formatting, single-file bug fixes, or non-breaking refactors already inside an approved task scope with no trust-boundary impact.

## Trade-offs

- **Pre-approval checkpoints** add a brief planning pause before high-blast-radius changes, preventing irreversible data loss, silent contract breaks, and unauthorized deletions.
- **Bounded post-approval execution** prevents approval fatigue and eliminates broken "proposal-only" stalls where agents refuse to edit files or run verifiers even after receiving explicit user approval.
- **Strict hierarchy** constrains ad-hoc shortcuts, requiring explicit ADRs when a higher invariant must be scoped or waived.

## Verification

- Confirm the active state (`pre-approval` vs. `approved scope`) before performing high-risk or destructive operations.
- Verify no Tier 3/4 rule or local workaround bypasses a Tier 0/1 invariant.
- Confirm repository controls (protected branches, required status checks, CODEOWNERS) enforce human review on critical paths rather than relying on convention alone.
