---
title: OAuth 2.0 and OpenID Connect
kind: reference
impact: critical
tags: [oauth2, oidc, pkce]
applies_to: [web, mobile, backend]
last_reviewed: "2026-12-30"
sources:
  - title: RFC 9700 OAuth 2.0 Security Best Current Practice
    url: https://www.rfc-editor.org/rfc/rfc9700
  - title: OpenID Connect Core 1.0
    url: https://openid.net/specs/openid-connect-core-1_0.html
---

# OAuth 2.0 & OpenID Connect

> Delegated authorization and federated identity following RFC 9700 / OAuth 2.1 security baselines.

## Scope

Apply to OAuth authorization, OpenID Connect authentication, mandatory PKCE, exact redirect matching, `state`/`nonce` validation, scopes, and token exchange.

## Guidance

### Authorization Code + PKCE (Mandatory for ALL Clients)

Per **RFC 9700** and **OAuth 2.1**, Authorization Code with PKCE (`S256`) is mandatory for **every** client — both public (SPA/mobile) and confidential (server-side) clients — to prevent authorization code injection and interception.

```text
1. Client generates high-entropy code_verifier (32 random bytes, base64url)
2. Client computes code_challenge = BASE64URL(SHA256(code_verifier))
3. Redirect to authorization endpoint with code_challenge, code_challenge_method=S256, state, and OIDC nonce
4. Authorization server authenticates user -> redirects to exact registered redirect_uri with code + state
5. Client verifies state, exchanges code + code_verifier (+ client auth if confidential) for tokens
```

```typescript
import crypto from 'node:crypto';

// Generate PKCE pair, CSRF state, and OIDC replay nonce
const codeVerifier = crypto.randomBytes(32).toString('base64url');
const codeChallenge = crypto
  .createHash('sha256')
  .update(codeVerifier)
  .digest('base64url');
const state = crypto.randomBytes(16).toString('base64url');
const nonce = crypto.randomBytes(16).toString('base64url');

// Store codeVerifier, state, and nonce in an HttpOnly, SameSite=Lax server/encrypted cookie (5-10 min TTL)
const authUrl = new URL('https://auth.example.com/authorize');
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('client_id', CLIENT_ID);
authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
authUrl.searchParams.set('scope', 'openid profile email');
authUrl.searchParams.set('code_challenge', codeChallenge);
authUrl.searchParams.set('code_challenge_method', 'S256');
authUrl.searchParams.set('state', state);
authUrl.searchParams.set('nonce', nonce);
```

### Flow Selection Guide

| Flow | Best For | PKCE (`S256`) |
|------|----------|---------------|
| Authorization Code + PKCE | SPA, Mobile, Server/BFF (all interactive clients) | Mandatory (public & confidential) |
| Client Credentials | Machine-to-machine backend calls | N/A |
| Device Authorization Grant | TV, CLI, IoT without browser | Recommended where supported |
| ~~Implicit (`response_type=token`)~~ | **PROHIBITED** by RFC 9700 / OAuth 2.1 | Never use |
| ~~Resource Owner Password~~ | **PROHIBITED** by RFC 9700 / OAuth 2.1 | Never use |

### OpenID Connect (OIDC)

OIDC adds an identity layer (`id_token`) on top of OAuth 2.0. Always verify signature via provider JWKS plus `iss`, `aud` (matches `client_id`), `exp`, and `nonce` before trusting user identity.

| Claim / Scope | Purpose |
|---------------|---------|
| `sub` | Stable, provider-scoped subject ID (primary account link key, not mutable `email`) |
| `iss` / `aud` / `exp` / `nonce` | Issuer, intended client, expiration, and replay protection |
| `email` + `email_verified` | Never auto-link accounts on unverified email |
| `openid` / `profile` / `email` / `offline_access` | Identity, profile attributes, email, and refresh token scopes |

### Auth Libraries (Node.js / TypeScript)

| Library | Role | Notes |
|---------|------|-------|
| `better-auth` | Full-featured TypeScript auth framework | Sessions, OAuth/OIDC, passkeys, MFA, orgs |
| `arctic` | Lightweight OAuth 2.0 client | Minimal provider wrappers with PKCE support |
| `openid-client` (v6) | Certified OIDC / OAuth 2.1 Relying Party | Strict RFC 9700, PKCE, DPoP, and FAPI compliance |
| `Auth.js` (`next-auth`) | Framework-integrated OAuth/session adapter | Confirm framework adapter maturity before adoption |

> **Deprecated:** Do **not** adopt `lucia` for new projects — the library has been archived and superseded by self-owned session patterns or maintained frameworks such as `better-auth`, `arctic`, and `openid-client` v6.

### Security Checklist

- [ ] Enforce PKCE (`S256`) on **all** authorization-code clients (public and confidential)
- [ ] Enforce exact string matching for `redirect_uri` (no wildcard or prefix matching)
- [ ] Validate `state` (CSRF) and `nonce` (ID token replay) and clear after single use
- [ ] Verify ID token signature via JWKS plus `iss`, `aud`, and `exp`
- [ ] Match accounts by `(provider, sub)` — never auto-merge on unverified `email`
- [ ] Keep tokens server-side (BFF) or in `HttpOnly; Secure; SameSite` cookies, never `localStorage`

## Verification

Test exact redirect URI rejection, missing/mismatched `code_verifier`, missing/reused `state` and `nonce`, wrong `iss`/`aud`, authorization-code replay, token substitution, unverified email linking, logout, and provider JWKS outage.

## Related

| File | When to Read |
|------|-------------|
| [jwt-deep.md](jwt-deep.md) | Token verification and refresh rotation |
| [session.md](session.md) | BFF session store after OAuth login |
| [passkey.md](passkey.md) | Phishing-resistant passwordless alternative |
| [SKILL.md](../SKILL.md) | Auth strategy decision tree |
