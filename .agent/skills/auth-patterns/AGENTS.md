# Auth Patterns Agent Rules

> Generated from 7 source rules for auth-patterns v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | decision | [Authentication Architecture Decision](rules/engineering-spec.md) | Separate identity proofing, authentication, session/token lifecycle, authorization, and recovery. Prefer an authorization-code flow with PKCE for delegated browser/mobile login and a revocable server- |
| critical | reference | [JWT Validation and Lifecycle](rules/jwt-deep.md) | `Header.Payload.Signature` — Header declares `alg`/`kid`/`typ`; Payload carries signed (unencrypted) claims; Signature binds header and payload to the signing key. |
| critical | reference | [Multi-Factor Authentication and Recovery](rules/mfa.md) | Apply to authenticator enrollment, step-up authentication, recovery codes, lost-device recovery, and factor replacement. |
| critical | reference | [OAuth 2.0 and OpenID Connect](rules/oauth2.md) | Per RFC 9700 and OAuth 2.1, Authorization Code with PKCE (`S256`) is mandatory for every client — both public (SPA/mobile) and confidential (server-side) clients — to prevent authorization code inject |
| critical | reference | [WebAuthn Passkeys](rules/passkey.md) | Origin-bound: Private keys stay on the authenticator or synced vault (iCloud Keychain, Google Password Manager, 1Password); signed assertions bind `rpID` and `origin`, blocking credential phishing. |
| critical | reference | [RBAC and ABAC Authorization](rules/rbac-abac.md) | Apply to roles, attributes, ownership, tenant isolation, policy evaluation, default denial, and authorization auditability. |
| critical | reference | [Session Management](rules/session.md) | Keep session payloads minimal (`userId`, `role`, `orgId`, `loginAt`, `lastActiveAt`). Enforce both an idle timeout (e.g., 30 min) and an absolute timeout (e.g., 24 h) in middleware. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
