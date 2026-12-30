---
title: Session Management
kind: reference
impact: critical
tags: [sessions, cookies, revocation]
applies_to: [web, backend]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP Session Management Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
---

# Session Management

> Cookie-based sessions, Redis store, fixation defense, and `O(k)` per-user revocation.

## Scope

Apply to session identifiers, cookies, fixation prevention, renewal, idle/absolute expiry, revocation, storage, and concurrent sessions.

## Guidance

### Stateless vs Stateful

| Aspect | Stateless (JWT) | Stateful (Session) |
|--------|-----------------|--------------------|
| Storage | Signed claims in token | Opaque ID -> server store |
| Scalability | No shared lookup on read | Shared store (Redis) |
| Revocation | Requires blocklist / short TTL | Immediate delete from store |
| Best for | Service-to-service / federated API | First-party web SSR and BFF apps |

### Secure Cookie Configuration

```typescript
import { RedisStore } from 'connect-redis';
import session from 'express-session';
import { createClient } from 'redis';

if (!process.env.REDIS_URL || !process.env.SESSION_SECRET) {
  throw new Error('REDIS_URL and SESSION_SECRET must be configured');
}

const redisClient = createClient({ url: process.env.REDIS_URL });
await redisClient.connect();

app.use(session({
  store: new RedisStore({ client: redisClient, prefix: 'sess:' }),
  name: '__Host-session', // Origin-bound: requires Secure, Path=/, no Domain
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 24h absolute ceiling
    path: '/',
  },
}));
```

### Cookie Security Flags

| Flag | Purpose | Requirement |
|------|---------|-------------|
| `httpOnly` | Blocks JavaScript (`document.cookie`) theft via XSS | Always |
| `secure` | Restricts transmission to HTTPS | Always in production |
| `sameSite: lax` | Baseline CSRF mitigation on top-level navigation | Minimum default |
| `sameSite: strict` | Strict CSRF isolation | High-value / admin portals |
| `__Host-` prefix | Prevents subdomain cookie-tossing (`Secure`, `Path=/`, no `Domain`) | Recommended default |

### Session Data Structure

Keep session payloads minimal (`userId`, `role`, `orgId`, `loginAt`, `lastActiveAt`). Enforce both an **idle timeout** (e.g., 30 min) and an **absolute timeout** (e.g., 24 h) in middleware.

### Session Lifecycle & `O(k)` Revocation

Never run `redis.keys('sess:*')` in production — `KEYS` blocks the single-threaded Redis event loop (`O(N)` over the entire keyspace). Maintain a per-user session index Set (`user_sessions:{userId}`) instead:

```typescript
import type { Request, Response } from 'express';

const SESSION_TTL_SEC = 24 * 60 * 60;

function regenerateSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate(err => (err ? reject(err) : resolve()));
  });
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save(err => (err ? reject(err) : resolve()));
  });
}

function destroySession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.destroy(err => (err ? reject(err) : resolve()));
  });
}

async function login(req: Request, res: Response) {
  const user = await authenticate(req.body);

  // Rotate session ID to prevent session fixation
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.loginAt = Date.now();
  await saveSession(req);

  // Track active session ID in a per-user Set for O(k) revocation
  const indexKey = `user_sessions:${user.id}`;
  await redisClient.multi()
    .sAdd(indexKey, req.sessionID)
    .expire(indexKey, SESSION_TTL_SEC)
    .exec();

  res.status(200).json({ ok: true });
}

async function logout(req: Request, res: Response) {
  const { userId } = req.session;
  const sessionId = req.sessionID;

  await destroySession(req);
  if (userId && sessionId) {
    await redisClient.sRem(`user_sessions:${userId}`, sessionId);
  }
  res.clearCookie('__Host-session', { path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
  res.status(204).end();
}

// O(k) revocation on password reset, MFA change, or account compromise
async function invalidateAllSessions(userId: string) {
  const indexKey = `user_sessions:${userId}`;
  const sessionIds = await redisClient.sMembers(indexKey);

  const tx = redisClient.multi();
  for (const sid of sessionIds) {
    tx.del(`sess:${sid}`);
  }
  tx.del(indexKey);
  await tx.exec();
}
```

### Session Security Checklist

- [ ] Promisify and await `req.session.regenerate` / `destroy` with error handling
- [ ] Enforce `httpOnly`, `secure`, `sameSite`, and `__Host-` cookie attributes
- [ ] Enforce idle (30 min) and absolute (24 h) timeouts server-side
- [ ] Revoke all user sessions in `O(k)` via `user_sessions:{userId}` on credential or privilege changes
- [ ] Never call `redis.keys('*')` in request or auth paths
- [ ] Emit redacted audit events (never log session IDs or cookie headers)

## Verification

Test session fixation prevention (pre-login cookie rejected after login), cookie flags, idle and absolute expiry, logout cleanup, `O(k)` password-change revocation across multiple devices, CSRF protection, Redis outage fail-closed behavior, and log redaction.

## Related

| File | When to Read |
|------|-------------|
| [jwt-deep.md](jwt-deep.md) | JWT as stateless alternative |
| [oauth2.md](oauth2.md) | OAuth / OIDC federated sessions |
| [mfa.md](mfa.md) | Step-up MFA with sessions |
| [SKILL.md](../SKILL.md) | Auth strategy decision tree |
