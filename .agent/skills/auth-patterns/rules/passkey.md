---
title: WebAuthn Passkeys
kind: reference
impact: critical
tags: [webauthn, passkeys, phishing-resistance]
applies_to: [web, mobile, backend]
last_reviewed: "2026-12-30"
sources:
  - title: W3C Web Authentication Level 3
    url: https://www.w3.org/TR/webauthn-3/
  - title: SimpleWebAuthn Server Package Documentation
    url: https://simplewebauthn.dev/docs/packages/server
  - title: Redis GETDEL Command Reference
    url: https://redis.io/docs/latest/commands/getdel/
---

# Passkeys (WebAuthn / FIDO2)

> Phishing-resistant, origin-bound public-key auth (`@simplewebauthn/*` v13).

## Scope

Apply to WebAuthn registration, authentication, atomic challenge consumption, relying-party validation, credential storage, and recovery.

## Guidance

### Passkey Fundamentals

- **Origin-bound**: Private keys stay on the authenticator or synced vault (iCloud Keychain, Google Password Manager, 1Password); signed assertions bind `rpID` and `origin`, blocking credential phishing.
- **Single-use challenges**: Store challenges in Redis with a 5-minute TTL and consume atomically via `GETDEL` so replayed responses always fail closed.

### Server Implementation (`@simplewebauthn/server` v13)

```bash
npm install @simplewebauthn/server @simplewebauthn/browser
```

#### Registration

```typescript
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';

const rpName = 'Your App';
const rpID = 'example.com';
const expectedOrigin = 'https://example.com';

async function beginRegistration(user: UserWithCredentials) {
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: new TextEncoder().encode(user.id), // Uint8Array required in v10+/v13
    userName: user.email,
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'required',
    },
    // Base64URLString IDs directly (no type: 'public-key' or Buffer conversion)
    excludeCredentials: user.credentials.map(c => ({
      id: c.credentialId,
      transports: c.transports,
    })),
  });

  await redis.set(`webauthn:reg:${user.id}`, options.challenge, 'EX', 300);
  return options;
}

async function finishRegistration(user: User, response: RegistrationResponseJSON) {
  const expectedChallenge = await redis.getdel(`webauthn:reg:${user.id}`);
  if (!expectedChallenge) throw new Error('Challenge missing, expired, or replayed');

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin,
    expectedRPID: rpID,
    requireUserVerification: true,
  });

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error('Passkey registration failed');
  }

  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;

  await db.credential.create({
    data: {
      userId: user.id,
      credentialId: credential.id, // Base64URLString
      publicKey: Buffer.from(credential.publicKey), // Uint8Array -> BYTEA/BLOB
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
    },
  });
}
```

#### Authentication

```typescript
import crypto from 'node:crypto';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';

async function beginAuthentication(user?: UserWithCredentials) {
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'required',
    ...(user && {
      allowCredentials: user.credentials.map(c => ({
        id: c.credentialId, // Base64URLString
        transports: c.transports,
      })),
    }),
  });

  const challengeId = crypto.randomBytes(16).toString('base64url');
  await redis.set(`webauthn:auth:${challengeId}`, options.challenge, 'EX', 300);
  return { options, challengeId }; // Set challengeId in HttpOnly SameSite=Lax cookie
}

async function finishAuthentication(
  challengeId: string,
  response: AuthenticationResponseJSON,
) {
  const expectedChallenge = await redis.getdel(`webauthn:auth:${challengeId}`);
  if (!expectedChallenge) throw new Error('Challenge missing, expired, or replayed');

  const stored = await db.credential.findUnique({
    where: { credentialId: response.id },
    include: { user: true },
  });
  if (!stored) throw new Error('Credential not found');

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: {
      id: stored.credentialId,
      publicKey: new Uint8Array(stored.publicKey),
      counter: stored.counter,
      transports: stored.transports,
    },
  });

  if (!verification.verified) throw new Error('Passkey authentication failed');

  await db.credential.update({
    where: { id: stored.id },
    data: { counter: verification.authenticationInfo.newCounter },
  });

  return stored.user;
}
```

### Frontend (`@simplewebauthn/browser` v13)

```typescript
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

async function registerPasskey() {
  const optsRes = await fetch('/api/auth/passkey/register');
  if (!optsRes.ok) throw new Error('Failed to fetch registration options');
  const credential = await startRegistration({ optionsJSON: await optsRes.json() });

  const verifyRes = await fetch('/api/auth/passkey/register/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credential),
  });
  if (!verifyRes.ok) throw new Error('Passkey registration failed');
}

async function loginWithPasskey() {
  const optsRes = await fetch('/api/auth/passkey/login');
  if (!optsRes.ok) throw new Error('Failed to fetch auth options');
  const assertion = await startAuthentication({ optionsJSON: await optsRes.json() });

  const verifyRes = await fetch('/api/auth/passkey/login/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(assertion),
  });
  if (!verifyRes.ok) throw new Error('Passkey authentication failed');
}
```

### Rollout Strategy

1. Offer passkeys as optional phishing-resistant MFA.
2. Prompt signed-in users to enroll a passkey after authentication.
3. Enable discoverable passkey-first sign-in (Conditional UI / autofill) with audited account recovery.

## Verification

Verify atomic `GETDEL` single-use challenge consumption (second submit fails), exact `expectedOrigin` and `expectedRPID` validation, `userVerification`, `Base64URLString` credential ID lookup, counter updates (including synced passkeys with counter `0`), duplicate registration rejection, and recovery/revocation across Chrome, Safari, Firefox, and Edge.

## Related

| File | When to Read |
|------|-------------|
| [mfa.md](mfa.md) | MFA with passkeys as second factor |
| [oauth2.md](oauth2.md) | OAuth/OIDC federated login |
| [session.md](session.md) | Session lifecycle after passkey auth |
| [SKILL.md](../SKILL.md) | Auth strategy decision tree |
