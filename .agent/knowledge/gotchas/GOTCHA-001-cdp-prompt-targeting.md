---
id: GOTCHA-001
schema_version: 1.0.0
kind: gotcha
title: Prompt actions can collide with transcript text
status: observed
scope:
  workspace: agent-skill-kit
  components: [ide-automation, cdp]
  symbols: [interaction-continue-button]
  platforms: [windows]
  ide: [antigravity]
claim: Loose substring matching and document-order traversal can select transcript history instead of the active Antigravity prompt action.
evidence:
  - type: observation
    ref: user-report:INT-001
    result: supports
    verified_at: 2026-09-29T00:00:00Z
    note: The report identified a transcript row as the selected target instead of the active prompt control.
provenance:
  type: user_report
  refs: [user-report:INT-001]
confidence: medium
valid_when:
  - field: ide
    operator: equals
    value: antigravity
last_verified: 2026-09-29
review_interval_days: 90
supersedes: []
---

# GOTCHA-001: Prompt Actions Can Collide with Transcript Text

## Observation

A user reported that an Antigravity CDP helper selected a completed transcript row containing “Run” instead of the active prompt action. The suspected mechanism was loose `includes('run')` matching combined with top-to-bottom scanning.

This repository does not contain the reported automation implementation or a regression fixture, so the claim remains `observed`, not `reproduced` or `verified`.

## Safe Recommendation

- Scope candidate elements to the active dialog or prompt container.
- Prefer stable semantic selectors when the IDE exposes them.
- Exclude transcript, history, completed activity, and disabled controls.
- Use exact action semantics rather than substring matches such as `run`.
- Locate or focus the prompt without choosing a permission option automatically.
- Require current policy or explicit user authority before activating a permission control.

Width thresholds and bottom-up traversal may reduce a particular false match, but they are layout-dependent heuristics and must not be treated as a security boundary.

## Verification Gap

Promotion to `reproduced` requires a sanitized DOM fixture or executable regression test. Promotion to `verified` additionally requires evidence that the fix selects only the prompt and does not approve unauthorized actions.

## Related Concept

- [Antigravity CDP automation authority boundary](../concepts/antigravity-cdp-automation.md)
