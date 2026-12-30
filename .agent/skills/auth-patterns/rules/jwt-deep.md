---
title: JWT Validation and Lifecycle
kind: reference
impact: critical
tags: [jwt, tokens, jwks]
applies_to: [backend, api]
last_reviewed: "2026-12-30"
sources:
  - title: RFC 7519 JSON Web Token
    url: https://www.rfc-editor.org/rfc/rfc7519
  - title: RFC 8725 JWT Best Current Practices
    url: https://www.rfc-editor.org/rfc/rfc8725
---

# JWT Deep Dive

> Token design, asymmetric signing, strict verification, key rotation, and refresh replay detection.

## Scope

Apply to signed JWT validation, claims, key discovery, rotation, revocation, and refresh-token boundaries. Do not treat JWT payloads as encrypted.

## Guidance

### JWT Structure

`Header.Payload.Signature` — Header declares `alg`/`kid`/`typ`; Payload carries signed (unencrypted) claims; Signature binds header and payload to the signing key.

### Signing Algorithms

| Algorithm | Type | Best For |
|-----------|------|----------|
| `EdDSA` | Asymmetric (Ed25519) | Modern default, compact and fast |
| `ES256` | Asymmetric (ECDSA P-256) | Mobile and high-throughput APIs |
| `RS256` | Asymmetric (RSA) | Broad enterprise / legacy interoperability |
| `HS256` | Symmetric (HMAC) | Single-service monolith only (never cross-service) |

> **Rule:** Use asymmetric keys whenever verifiers are separate from the issuer. Always pin an explicit `algorithms` allowlist on verification to prevent `alg: none` and RSA-to-HMAC key-confusion attacks.

### Claims Best Practices

| Claim | Purpose | Required? |
|-------|---------|-----------|
| `sub` | Subject (stable user ID) | Yes |
| `iss` | Exact expected issuer URI | Yes |
| `aud` | Intended audience identifier | Yes |
| `exp` | Expiry (Unix seconds; ≤ 15m for access tokens) | Yes |
| `iat` | Issued at | Yes |
| `jti` | Unique token ID (UUID) | Required for refresh / revocation |
| `type` | Explicit token purpose (`access` vs `refresh`) | Required when issuing multiple token types |

```typescript
// Minimal claims — never store PII (email, address, full profile) in JWT payloads
{ sub: 'user_abc123', type: 'access', org: 'org_xyz', scope: 'read write' }
```

### Access + Refresh Token Pattern with Rotation

Prefer `jose` (`SignJWT` / `jwtVerify`) on Edge runtimes and modern Node.js, or `jsonwebtoken` with explicit asymmetric keys and strict verification options:

```typescript
import crypto from 'node:crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';

const ISSUER = 'https://auth.example.com';
const AUDIENCE = 'https://api.example.com';

// Asymmetric PEM keys loaded from secret manager (never symmetric ACCESS_SECRET with RS256)
const ACCESS_PRIVATE_KEY = process.env.ACCESS_PRIVATE_KEY!;
const ACCESS_PUBLIC_KEY = process.env.ACCESS_PUBLIC_KEY!;
const REFRESH_PRIVATE_KEY = process.env.REFRESH_PRIVATE_KEY!;
const REFRESH_PUBLIC_KEY = process.env.REFRESH_PUBLIC_KEY!;

function generateTokenPair(userId: string) {
  const accessToken = jwt.sign(
    { sub: userId, type: 'access' },
    ACCESS_PRIVATE_KEY,
    { algorithm: 'RS256', expiresIn: '15m', issuer: ISSUER, audience: AUDIENCE },
  );

  const refreshToken = jwt.sign(
    { sub: userId, type: 'refresh', jti: crypto.randomUUID() },
    REFRESH_PRIVATE_KEY,
    { algorithm: 'RS256', expiresIn: '7d', issuer: ISSUER, audience: ISSUER },
  );

  return { accessToken, refreshToken };
}

function verifyAccessToken(token: string): JwtPayload & { sub: string; type: 'access' } {
  const decoded = jwt.verify(token, ACCESS_PUBLIC_KEY, {
    algorithms: ['RS256'],
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'access' || typeof decoded.sub !== 'string') {
    throw new Error('Invalid access token claims');
  }
  return decoded as JwtPayload & { sub: string; type: 'access' };
}

async function refreshTokens(oldRefreshToken: string) {
  const decoded = jwt.verify(oldRefreshToken, REFRESH_PUBLIC_KEY, {
    algorithms: ['RS256'],
    issuer: ISSUER,
    audience: ISSUER,
  });

  // Assert token type, subject, and non-empty jti BEFORE touching Redis
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    decoded.type !== 'refresh' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.jti !== 'string' ||
    decoded.jti.length === 0
  ) {
    throw new Error('Invalid refresh token claims');
  }

  // Atomic NX write detects concurrent or replayed refresh attempts without TOCTOU race
  const marked = await redis.set(`used_refresh:${decoded.jti}`, '1', 'EX', 7 * 86400, 'NX');
  if (marked === null) {
    await revokeAllSessions(decoded.sub);
    throw new Error('Refresh token reuse detected');
  }

  return generateTokenPair(decoded.sub);
}
```

### Key Rotation & JWKS

Publish active and grace-period public keys at `/.well-known/jwks.json` with distinct `kid` values:

```json
{
  "keys": [
    { "kid": "key-2026-04", "kty": "RSA", "use": "sig", "alg": "RS256" },
    { "kid": "key-2026-01", "kty": "RSA", "use": "sig", "alg": "RS256" }
  ]
}
```

| Environment | Rotation Frequency | Overlap Grace Period |
|-------------|--------------------|----------------------|
| Production | Every 90 days | 30 days |
| High security | Every 30 days | 14 days |

### Anti-Patterns

| Don't | Do |
|-------|----|
| Store JWTs in `localStorage` | Deliver via `HttpOnly; Secure; SameSite` cookies (or BFF session) |
| Call `jwt.verify(token, key)` without `algorithms` | Always pin `{ algorithms: ['RS256'], issuer, audience }` |
| Pass an access token into the refresh endpoint | Assert `payload.type === 'refresh'` and non-empty `payload.jti` |
| Reuse one key across access/refresh or environments | Isolate signing keys by token purpose and environment |
| Put PII or bloated profiles in claims | Keep claims minimal; query fresh state server-side |

## Verification

Reject tokens with an unexpected `alg`, `none` algorithm, mismatched `iss`/`aud`, wrong `type`, missing/empty `jti`, invalid signature, expired `exp`, or future `nbf`. Test key rotation overlap, concurrent refresh replay (verifying full session revocation), and JWKS fetch failure without falling back to acceptance.

## Related

| File | When to Read |
|------|-------------|
| [oauth2.md](oauth2.md) | OAuth2 / OIDC flows that issue JWTs |
| [session.md](session.md) | Stateful revocable alternative to JWT |
| [rbac-abac.md](rbac-abac.md) | Permission enforcement boundaries |
| [SKILL.md](../SKILL.md) | Auth strategy decision tree |
