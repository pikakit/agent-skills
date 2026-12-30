---
title: Authorized Security Assessment Process
summary: Enforce written rules of engagement, ATT&CK-mapped least-disruptive hypotheses, redacted evidence chains, immediate stop-on-drift controls, and owner-verified cleanup before closing any offensive engagement.
kind: process
impact: critical
tags: [offensive-security, authorization, evidence, attack]
applies_to: [web, api, cloud, enterprise]
last_reviewed: "2026-12-30"
sources:
  - title: NIST SP 800-115 Technical Guide to Information Security Testing
    url: https://csrc.nist.gov/pubs/sp/800/115/final
  - title: MITRE ATT&CK Enterprise Matrix
    url: https://attack.mitre.org/matrices/enterprise/
---

# Authorized Security Assessment Process

## Preconditions

Obtain written authorization identifying system owners, exact in-scope targets, exclusions, permitted techniques, testing window, source addresses, data-handling rules, emergency contacts, stop conditions, and approvers. Confirm backups, defensive monitoring, and an active escalation channel. Return `BLOCKED` immediately whenever authorization or ownership is ambiguous.

## Procedure

1. Convert engagement objectives into testable hypotheses mapped to MITRE ATT&CK technique identifiers.
2. Validate every target IP, hostname, tenant, and account against the signed scope and exclusion list before action.
3. Select the least disruptive verification method capable of proving or disproving each hypothesis.
4. Capture timestamped, minimal, redacted evidence alongside defensive telemetry and detection outcomes.
5. Stop immediately on unexpected sensitive-data exposure, availability degradation, scope drift, or loss of monitoring.
6. Deliver reproducible preconditions, business impact, detection coverage findings, and prioritized remediation.
7. Remove every test account, payload, temporary rule, and artifact, and obtain explicit owner verification of cleanup.

## Rollback

Define explicit rollback steps for every test action prior to execution. Restore altered configuration, revoke temporary credentials, delete created resources, and confirm service health. Retain only authorized redacted evidence within the agreed retention window, and escalate any incomplete cleanup as an incident.

## Exit Gate

Exit only when scope compliance, redacted evidence custody, complete cleanup, service health, remediation ownership, and written owner closure are documented. Initial access never authorizes unapproved lateral movement; return `BLOCKED` or `STOPPED` rather than improvising outside the signed rules of engagement.
