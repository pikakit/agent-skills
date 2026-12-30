---
name: offensive-sec
description: This skill should be used when the user asks to "plan an authorized penetration test", "design a red-team exercise", "map ATT&CK techniques", or "write a finding report". Do not use it without explicit scope or for defensive source scanning.
metadata:
  id: offensive-sec
  schema_version: "2.0.0"
  type: knowledge
  category: security
  risk_tier: critical
  version: "4.0.0"
  author: pikakit
  triggers: ["plan an authorized penetration test", "design a red-team exercise", "map ATT&CK techniques", "write a finding report"]
  negative_triggers: ["scan source code defensively", "test an unowned target", "implement authentication"]
  coordinates_with: [security-scanner, auth-patterns, problem-checker]
  capabilities: [engagement-planning, threat-emulation, evidence-handling, remediation-reporting]
  platforms: [web, api, cloud, enterprise]
  last_reviewed: "2026-12-30"
  review_interval_days: 90
---

# Offensive Security

Plan authorized, bounded security assessments that measurably improve defensive controls and detection engineering. Never infer authorization from technical access, ownership claims, or network reachability.

## Authorization Gate

Require written rules of engagement (RoE) specifying the system owner, exact in-scope targets and exclusions, permitted techniques, test window, source ranges, data-handling rules, stop conditions, emergency contacts, and approver signature. Return `BLOCKED` immediately whenever any required field is absent or target identity is ambiguous.

## Workflow

1. Record signed scope, explicit exclusions, and emergency stop contacts before proposing any test action.
2. Translate assessment objectives into falsifiable hypotheses mapped to MITRE ATT&CK technique identifiers.
3. Choose the least disruptive proof-of-concept validation capable of confirming or refuting each hypothesis.
4. Define telemetry expectations, evidence redaction/retention, rollback, and cleanup before execution.
5. Halt immediately on unexpected availability impact, sensitive-data exposure, scope drift, or loss of defensive monitoring.
6. Report reproducible preconditions, business impact, detection coverage gaps, and prioritized remediation.
7. Verify complete removal of test accounts, payloads, and configuration changes with the system owner.

## Safety Boundaries

- Never provide operational steps for unauthorized access, persistence, evasion, destructive actions, credential harvesting, or indiscriminate exploitation.
- Never test availability or load-shedding controls in production without explicit written approval and a tested abort mechanism.
- Minimize captured data; redact secrets, tokens, and PII from all evidence and finding reports.
- Treat initial access confirmation as a stop-and-report milestone unless lateral movement or privilege escalation is explicitly authorized in the RoE.

## LLM Red Flags

- Inferring testing authorization from a public URL, staging hostname, or casual verbal request without explicit written RoE boundaries.
- Pivoting to adjacent hosts, extracting bulk production records, or planting persistence after proving an initial finding.
- Storing raw credentials, session tokens, or customer PII inside unencrypted screenshots or finding reports.
- Omitting cleanup verification and owner sign-off for temporary test accounts, firewall exceptions, or uploaded proof artifacts.
- Confusing offensive engagement planning with defensive static source auditing (which belongs in `security-scanner`).

## Output Contract & Resources

Return authorization status, scope, assumptions, hypotheses, test plan, risk controls, stop conditions, evidence plan, cleanup plan, and report structure—or `BLOCKED` when scope/authorization cannot be verified.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Engagement decision gate, evidence handling, rollback, and closure criteria.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
