---
name: code-constitution
description: This skill should be used when the user asks to govern a breaking change, review a critical data boundary, resolve a doctrine conflict, or assess agent authority.
metadata:
  id: code-constitution
  schema_version: "2.0.0"
  type: knowledge
  category: meta
  risk_tier: critical
  version: "4.0.0"
  author: pikakit
  triggers: ["govern a breaking change", "review a critical data boundary", "resolve a doctrine conflict", "assess agent authority"]
  negative_triggers: ["perform a routine code review", "scan source code for vulnerabilities", "format source code"]
  coordinates_with: [code-review, security-scanner, system-design]
  capabilities: ["governance precedence", "change risk classification", "doctrine enforcement", "violation response"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 90
---

# Code Constitution

Enforce non-negotiable engineering invariants, authority precedence, data truth boundaries, and fail-closed verification on high-impact changes without stalling approved execution.

## Core Invariants

1. **Strict Authority Precedence**: Workspace safety policies (`GEMINI.md`) override constitutional invariants (`code-constitution`), which override workflow contracts and accepted ADRs, which override domain skill rules and local style preferences.
2. **Pre-Approval Hard Stops vs. Bounded Post-Approval Execution**: Stop and ask before destructive deletes, unapproved breaking contract/schema changes, auth/security boundary changes, or scope escapes. Once a plan is explicitly approved, execute continuously inside the approved scope and verify end-to-end without reverting to proposal-only paralysis.
3. **Authoritative Source of Truth**: Server-side logic and persistent storage own canonical state and audit history. Clients validate UX and render speculative/optimistic state clearly isolated from persisted truth—never silently mutating authoritative records or rewriting append-only ledgers.
4. **Fail-Closed Verification**: Missing tools, unexecuted tests, or parser errors remain `INCOMPLETE`/`ERROR` and block high-risk gates; never coerce errors or assumptions into `PASS`.
5. **Honest Ownership-Scoped Rollback**: Revert only the offending change set within owned scope and disclose any state that cannot be reversed automatically.

## Workflow

1. Classify blast radius (`standard`, `high`, `critical`), touched trust boundaries, data classes, compatibility impact, and rollback path.
2. Resolve any conflicting rules using [authority-and-precedence.md](rules/authority-and-precedence.md) and confirm whether a pre-approval checkpoint is required.
3. Verify server authority, schema/contract validation, append-only audit trails, and optimistic-state isolation via [data-invariants-and-history.md](rules/data-invariants-and-history.md).
4. Handle any detected invariant breach or justified temporary waiver strictly through [violation-and-exception-protocol.md](rules/violation-and-exception-protocol.md).
5. Close the change against [engineering-spec.md](rules/engineering-spec.md) with fresh, reproducible verification evidence.

## LLM Red Flags

- Treating an agent as permanently "proposal-only" after the user explicitly approved execution, or conversely executing destructive/breaking mutations before approval.
- Letting client code compute or overwrite authoritative balances, permissions, entitlements, or audit records without server validation.
- Updating or deleting historical audit/ledger entries in place instead of appending compensating correction records.
- Shipping a schema or public API break without an expand-and-contract migration plan or explicit breaking-change sign-off.
- Introducing "temporary" rule waivers without an ADR, named owner, compensating control, and expiry date.
- Running broad `git reset --hard` / destructive cleanups that wipe unrelated concurrent changes instead of ownership-scoped rollback.

## Resource Map (4 Rules)

Load only the rules matching the active governance question; compiled index in [AGENTS.md](AGENTS.md).

| Impact | Kind | Rule | Focus |
|---|---|---|---|
| `critical` | `decision` | [authority-and-precedence.md](rules/authority-and-precedence.md) | Precedence ladder and pre- vs. post-approval execution boundaries |
| `critical` | `reference` | [data-invariants-and-history.md](rules/data-invariants-and-history.md) | Authoritative storage, schema boundaries, append-only history, optimistic UI |
| `high` | `process` | [violation-and-exception-protocol.md](rules/violation-and-exception-protocol.md) | Fail-closed violation triage, risk-tiered ADR waivers, scoped rollback |
| `high` | `process` | [engineering-spec.md](rules/engineering-spec.md) | v5 governance review checklist and release exit gate |

## Boundaries

- Route routine diff/PR quality inspection to `code-review`.
- Route OWASP vulnerability hunting, dependency scanning, and secret audits to `security-scanner`.
- Route multi-option architectural trade-off exploration to `system-design`.
- Treat constitutional rules as engineering governance policy, not external legal or regulatory counsel.
