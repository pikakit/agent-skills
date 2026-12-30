# Api Architect Agent Rules

> Generated from 11 source rules for api-architect v3.9.224. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | decision | [API Style Selection](rules/api-style.md) | Select an API style from consumer diversity, contract needs, query shape, ownership, and compatibility constraints. Keep public interoperability separate from internal implementation convenience. |
| high | decision | [Authentication Patterns](rules/auth.md) | Separate authentication, session management, token delegation, and authorization. Prefer established identity protocols and platform libraries over custom token formats. |
| high | process | [API Contract Release Gate](rules/engineering-spec.md) | Select an API style from consumer and change requirements. |
| high | decision | [GraphQL Principles](rules/graphql.md) | Adopt GraphQL when consumers need controlled graph-shaped projections and the team can operate schema evolution, field-level authorization, batching, cost controls, and observability. |
| high | decision | [Rate Limiting Principles](rules/rate-limiting.md) | Select a limiter from the protected resource, abuse model, fairness unit, burst tolerance, and distributed consistency needs. Derive limits from capacity tests and product policy, not universal number |
| high | decision | [Response Format Principles](rules/response.md) | Use native HTTP status codes and headers plus a direct, media-type-specific resource body for successful responses (`application/json`). Standardize all HTTP API errors on RFC 9457 Problem Details (`C |
| high | reference | [REST Principles](rules/rest.md) | Model stable resources rather than database tables. Use safe and idempotent methods according to RFC 9110, validate media types, define concurrency behavior, and keep authorization independent from pr |
| critical | process | [API Security Testing](rules/security-testing.md) | Inventory operations, versions, identities, objects, properties, and business flows. |
| high | decision | [Versioning Strategies](rules/versioning.md) | Prefer additive compatible evolution. Introduce an explicit version boundary only when semantics cannot remain compatible, and pair deprecation with measurable consumer migration. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [API Documentation Principles](rules/documentation.md) | Generate or validate OpenAPI from the same contract used by implementation tests. Keep examples synthetic, define reusable schemas, document authorization per operation, and publish deprecation and co |
| standard | decision | [tRPC Principles](rules/trpc.md) | Use tRPC v11 only when client and server share TypeScript contracts, release coordination, and a compatible trust boundary. Standardize React clients on `@trpc/tanstack-react-query` (`queryOptions` /  |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
