---
title: Dynamic Question Generation and Socratic Inquiry
summary: Limit discovery to 1-3 consequence-backed multiple-choice questions that prune irreversible architectural forks while defaulting reversible choices and omitting repo-observable facts.
kind: reference
impact: standard
tags: [inquiry, discovery, decision-trees, trade-offs]
applies_to: [idea-storm]
last_reviewed: "2026-12-30"
sources:
  - title: Microsoft Azure Well-Architected Framework
    url: https://learn.microsoft.com/en-us/azure/well-architected/what-is-well-architected-framework
  - title: Google Cloud Architecture Framework
    url: https://cloud.google.com/architecture/framework
---

# Dynamic Question Generation and Socratic Inquiry

## Guidance

### 1. Core Principles

- **Questions Reveal Consequences:** Connect every inquiry to concrete cost, complexity, latency, security, or lock-in impact—never ask abstract preference questions.
- **Inspect Before Asking:** Never ask about stack, frameworks, or conventions already observable in repository files.
- **Minimum Viable Questions (MVQ):** Ask at most 1–3 focused questions per round. Omit any question that fails to eliminate at least one candidate implementation path.
- **Option-Backed With a Default:** Offer 2–3 mutually exclusive choices with a recommended default so the user can approve in one reply.

### 2. Inquiry Formulation Pattern

```markdown
BAD: "What authentication do you want?"
GOOD: "Which authentication model fits your launch constraints?
  1. Email/password + server sessions (Recommended) — instant revocation, zero third-party IdP dependency, requires password reset flow.
  2. OAuth / SSO provider — faster signup and delegated credential storage, adds external IdP dependency.
  3. Magic links / passwordless — avoids stored passwords, depends on transactional email deliverability."
```

### 3. High-Leverage Architectural Fork Categories

- **Identity & Tenancy:** Server sessions vs. stateless tokens; single-tenant vs. strict multi-tenant row/schema isolation.
- **Persistence & Consistency:** Relational ACID transactions vs. document/KV storage; strong vs. eventual consistency at write boundaries.
- **Sync vs. Async Transport:** Request/response HTTP vs. SSE (unidirectional push) vs. WebSockets (stateful bidirectional) vs. background job queues.
- **Deployment & Compliance:** Serverless/edge runtime constraints vs. long-lived containers; data residency, PII retention, or audit logging obligations.

### 4. Pruning Algorithm

1. Extract concrete requirements and implicit assumptions from the prompt and inspected codebase.
2. Flag only irreversible or high-blast-radius forks (`schema`, `auth`, `public API`, `billing`, `compliance`).
3. Draft 2–3 realistic choices per fork with a clear default and trade-off summary.
4. Convert low-impact, reversible uncertainties into explicit stated assumptions and proceed once blocking forks are answered.
