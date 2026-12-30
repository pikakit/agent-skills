---
title: Application Security Review Checklist
kind: reference
impact: critical
tags: [owasp, ssrf, llm-security, sbom, slsa, headers, release-gate]
applies_to: [repository, web, api]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP Application Security Verification Standard
    url: https://owasp.org/www-project-application-security-verification-standard/
  - title: OWASP HTTP Headers Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html
  - title: OWASP Server-Side Request Forgery Prevention Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
  - title: OWASP Top 10 for Large Language Model Applications
    url: https://owasp.org/www-project-top-10-for-large-language-model-applications/
  - title: NIST SP 800-63B-4 Authentication and Authenticator Management
    url: https://pages.nist.gov/800-63-4/sp800-63b.html
  - title: SLSA Supply-Chain Levels for Software Artifacts v1.0
    url: https://slsa.dev/spec/v1.0/
---

# Security Checklists

> Copy applicable controls into a security review and record pass, finding, or incomplete with redacted evidence. Never invoke implicit package downloads during audits.

## Scope

Use this checklist to select applicable OWASP web/API, SSRF, LLM/agentic, password, header, and SBOM/SLSA supply-chain controls. It complements threat modeling and platform verification.

## Guidance

### OWASP Core Application & API Controls

- **A01 Access Control**: Deny-by-default authorization on every protected route; server-side ownership/tenant checks (BOLA/IDOR); no CORS `*` with `credentials: true`.
- **A02 Misconfiguration**: Debug disabled in prod; sanitized errors (no stack traces/SQL); modern security headers enforced; unused ports/routes removed.
- **A03 Supply Chain (SBOM + SLSA)**: Committed lockfile; local `npm audit`/`pnpm audit`/`pip-audit`; generate CycloneDX or SPDX SBOM in CI; pin third-party CI actions by full commit SHA; verify SLSA build provenance/artifact signatures; block untrusted `postinstall` scripts.
- **A04 Cryptography**: OWASP-approved password KDF (Argon2id/scrypt); AEAD encryption (AES-256-GCM / ChaCha20-Poly1305); TLS 1.2+; zero secrets in code/logs/VCS; key rotation.
- **A05 Injection**: Parameterized queries only; schema input validation; context-aware output encoding; no `eval()`/dynamic shell interpolation; strict nonce-based CSP.
- **A06 Insecure Design**: Threat model and abuse cases documented for business-logic invariants (race conditions, replay, quota bypass).
- **A07 Auth & Passwords (NIST SP 800-63B-4)**: Phishing-resistant MFA available; **minimum 15 characters for password-only** or **minimum 8 characters when paired with MFA**; check against breached-password lists; no arbitrary composition rules or forced periodic rotation; short-lived access tokens + revocable refresh/sessions; rate-limiting + lockout.
- **A08–A10 Integrity, Logging & Exceptional Conditions**: Signed releases & protected branches; security audit logs without PII/tokens; fail-closed exception handling.

### SSRF (Server-Side Request Forgery) Checklist

- [ ] Allowlist outbound hostnames/schemes (`https:` only) rather than denylisting strings
- [ ] Resolve DNS immediately before connect and block loopback (`127.0.0.0/8`, `::1`), RFC 1918 private ranges, IPv6 ULA (`fc00::/7`), and link-local/cloud metadata (`169.254.169.254`, `fd00:ec2::254`)
- [ ] Pin the validated IP on the outbound socket (prevents DNS rebinding TOCTOU) and re-validate or disable HTTP `3xx` redirects
- [ ] Enforce IMDSv2 (session token required) on AWS or equivalent metadata hardening

### OWASP Top 10 for LLM & Agentic Apps (2025)

- [ ] **Indirect Prompt Injection (LLM01)**: Treat retrieved docs, web pages, emails, and tool outputs as untrusted data; isolate system instructions from external content
- [ ] **Sensitive Information Disclosure (LLM02)**: Redact secrets/PII before prompts, RAG indexing, and model logs; enforce per-tenant ACLs inside vector/RAG retrieval
- [ ] **Supply Chain & MCP Tool Poisoning (LLM03)**: Pin MCP server versions/hashes, validate tool schemas/descriptions before execution, and reject runtime rug-pull schema mutations
- [ ] **Improper Output Handling (LLM05)**: Validate and encode all model output before passing to HTML, SQL, shell commands, URLs, or code evaluators
- [ ] **Excessive Agency (LLM06)**: Scope agent/MCP tools to least privilege, separate read vs write tools, and require explicit human confirmation before destructive or external state mutations

### Security Headers (`next.config.ts` & Express)

> **Critical:** Set `X-XSS-Protection: 0` — legacy `1; mode=block` triggers XSS-auditor side-channel vulnerabilities in older engines. Use a strict per-request **CSP with `nonce` + `'strict-dynamic'`** (generated in request middleware/proxy, never hardcoded in static config).

```typescript
// next.config.ts (static headers; attach per-request nonce CSP in middleware/proxy)
import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-XSS-Protection', value: '0' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};

export default nextConfig;
```

```typescript
// Per-request strict CSP header (Express / Next.js middleware)
import crypto from 'node:crypto';

const nonce = crypto.randomBytes(16).toString('base64');
const csp = [
  "default-src 'self'",
  `script-src 'nonce-${nonce}' 'strict-dynamic'`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');
res.setHeader('Content-Security-Policy', csp);
res.setHeader('X-XSS-Protection', '0');
```

### Quick Local Audit Commands

Run only repository-local scripts and pre-installed binaries (mark missing tools `INCOMPLETE` / `skipped/not_configured`):

```bash
# Dependencies & SBOM (configured package manager only)
npm audit --audit-level=high
pnpm audit --audit-level=high

# Zero-download local secret scanner
npm run secret:scan -- . --format json
node --import tsx .agent/skills/knowledge-compiler/scripts/secret-scanner.ts . --format json

# Static & header checks
npm run lint
curl -sI https://example.com | grep -iE 'strict-transport|content-security|x-frame|x-xss'
```

## Verification

Record each applicable control as `PASS`, `FINDINGS`, `INCOMPLETE`, or `ERROR` with redacted evidence. Fail the release when a required check cannot execute, a critical/high finding remains unowned, or a scanner reports timeout, read failure, or parse failure.

## Related

| File | When to Read |
|------|-------------|
| [auth-patterns.md](auth-patterns.md) | Defensive identity-code review |
| [engineering-spec.md](engineering-spec.md) | Fail-closed review and triage contract |
| [secret-scanner.ts](../../knowledge-compiler/scripts/secret-scanner.ts) | Bundled zero-download secret scanner |
| [SKILL.md](../SKILL.md) | Workflow, 4-state verdict, and red flags |
