---
id: CON-002
schema_version: 1.0.0
kind: concept
title: Antigravity CDP automation authority boundary
status: verified
scope:
  workspace: agent-skill-kit
  components: [ide-automation, cdp]
  platforms: [windows]
  ide: [antigravity]
claim: IDE automation may identify and focus a permission prompt, but it must not grant permission unless current policy and user authority explicitly permit that exact action.
evidence:
  - type: repo_file
    ref: .agent/rules/GEMINI.md
    result: supports
    verified_at: 2026-12-30T00:00:00Z
  - type: observation
    ref: user-report:INT-001
    result: supports
    verified_at: 2026-12-30T00:00:00Z
    note: The report observed a transcript row being selected instead of the active prompt control.
provenance:
  type: repository_verification
  refs: [.agent/rules/GEMINI.md, user-report:INT-001]
confidence: high
valid_when:
  - field: ide
    operator: equals
    value: antigravity
last_verified: 2026-12-30
review_interval_days: 90
supersedes: []
---

# Antigravity CDP Automation Authority Boundary

## Summary

CDP automation can improve prompt discovery and prevent accidental interaction with transcript history. It does not inherit authority to approve the action represented by a prompt.

## Guidance

- Prefer semantic selectors scoped to the active dialog or prompt container.
- Inspect prompt type, requested capability, and enabled state before proposing an interaction.
- Exclude transcript rows and completed activity from action-target searches.
- Treat destructive, credential, permission, deployment, and external-write prompts as authority boundaries.
- Stop and request a decision when existing policy does not explicitly authorize the exact action.

Broad text matching is useful only as a negative safety signal. It must not become a catch-all permission clicker because labels and UI layout can change between IDE versions.

## Related Knowledge

- [GOTCHA-001: Prompt actions can collide with transcript text](../gotchas/GOTCHA-001-cdp-prompt-targeting.md)
- Repository authority rule: `.agent/rules/GEMINI.md` (declared as structured evidence above)
