---
name: api-architect
description: Choose API styles, define OpenAPI/GraphQL/tRPC contracts, plan versioning, and review API security boundaries. Not for endpoint implementation or DB migrations.
metadata:
  id: api-architect
  schema_version: 2.0.0
  type: hybrid
  category: architecture
  risk_tier: high
  version: 3.9.224
  author: pikakit
  triggers: [choose an API style,design an API contract,plan API versioning,review an API boundary]
  negative_triggers: [implement an existing endpoint,write database migrations directly,penetration-test a live API]
  coordinates_with: [data-modeler,auth-patterns,security-scanner,nodejs-pro]
  capabilities: [API style selection,contract design,compatibility planning,API security review]
  entrypoints:
    api-audit: {script: .agent/skills/api-architect/scripts/api_contract_audit.ts,network: false,read_only: true,args_template: [--root,"{project}",--format,json]}
  platforms: [cross-platform]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# API Architect

Design contracts from consumers, trust boundaries, consistency needs, and change constraints. Prefer standards-based, machine-readable contracts and explicit compatibility policy.

## Workflow

Inspect existing API specs, routes, and client types in the repository first; ask only for unobservable consumer or SLA constraints.

1. Identify consumers, ownership, data sensitivity, latency, availability, and lifecycle constraints.
2. Choose REST, GraphQL, tRPC, or gRPC from consumer and boundary requirements rather than fashion.
3. Define resource/operation semantics, validation, RFC 9457 error responses, cursor pagination, idempotency keys, and authorization.
4. Publish a contract-driven OpenAPI 3.1 / GraphQL / typed schema and explicit compatibility policy.
5. Threat-model object (BOLA), property (BOPLA), function (BFLA), and resource consumption authorization.
6. Verify with contract, negative, load, and security tests.

## LLM Red Flags

- Wrapping every `2xx` HTTP response in `{ success: true, data }` or returning `200 OK` with error bodies instead of native HTTP statuses + RFC 9457 `application/problem+json`.
- Maintaining hand-written OpenAPI 3.0 YAML disconnected from runtime schemas instead of contract-validated OpenAPI 3.1.
- Omitting `Idempotency-Key` semantics on non-idempotent POST mutations (payments, orders, provisioning).
- Using deep `OFFSET` pagination on large or mutating collections instead of opaque cursor/keyset pagination.
- Passing raw request bodies into ORM creates/updates without field allowlists (BOPLA / mass assignment) or skipping object ownership checks (BOLA).
- Emitting legacy tRPC v10 `@trpc/next` hooks instead of tRPC v11 `@trpc/tanstack-react-query` (`queryOptions` + App Router RSC prefetch/hydration).

## CLI

```bash
# Offline OpenAPI 3.0/3.1 contract validator ($ref integrity, error/security/pagination checks, --base breaking-change diff)
node --import tsx .agent/skills/api-architect/scripts/api_contract_audit.ts [targetDir] [--root <dir>] [--base <gitRef>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [api]` in text mode), `1` contract errors found, `2` invalid flags or git/runtime error.

## Routing

| Concern | Read |
|---|---|
| Style selection (REST / GraphQL / tRPC) | [api-style.md](rules/api-style.md) |
| REST endpoints, status codes, pagination | [rest.md](rules/rest.md) |
| GraphQL schemas & resolvers | [graphql.md](rules/graphql.md) |
| tRPC v11 typed procedures & RSC hydration | [trpc.md](rules/trpc.md) |
| Native responses & RFC 9457 errors | [response.md](rules/response.md) |
| Versioning & compatibility | [versioning.md](rules/versioning.md) |
| Authentication & authorization boundaries | [auth.md](rules/auth.md) |
| Rate limiting & quotas | [rate-limiting.md](rules/rate-limiting.md) |
| OpenAPI 3.1 & contract docs | [documentation.md](rules/documentation.md) |
| Security test cases | [security-testing.md](rules/security-testing.md) |
| Cross-cutting release gate | [engineering-spec.md](rules/engineering-spec.md) |

Route endpoint implementation to the language skill (`nodejs-pro` / `python-pro`) and active vulnerability scanning to `security-scanner`.
