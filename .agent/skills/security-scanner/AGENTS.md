# Security Scanner Agent Rules

> Generated from 3 source rules for security-scanner v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | reference | [Authentication Security Review](rules/auth-patterns.md) | Use a password-specific KDF and work factor that follow current OWASP guidance and are calibrated on deployment hardware. |
| critical | reference | [Application Security Review Checklist](rules/checklists.md) | A01 Access Control: Deny-by-default authorization on every protected route; server-side ownership/tenant checks (BOLA/IDOR); no CORS `*` with `credentials: true`. |
| critical | process | [Fail-Closed Security Review Process](rules/engineering-spec.md) | Map entry points, identities, privileged operations, storage, and outbound integrations. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
