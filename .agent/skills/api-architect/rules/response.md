---
title: "Response Format Principles"
kind: decision
impact: high
tags: [api, response, rfc9457, problem-details, pagination]
applies_to: [api-architect]
last_reviewed: "2026-12-30"
sources:
  - title: RFC 9457 Problem Details for HTTP APIs
    url: https://datatracker.ietf.org/doc/html/rfc9457
---

# Response Format Principles

> Native HTTP status codes + direct resource bodies on success; **RFC 9457 `application/problem+json`** for errors.

## Decision

Use native HTTP status codes and headers plus a direct, media-type-specific resource body for successful responses (`application/json`). Standardize all HTTP API errors on **RFC 9457 Problem Details (`Content-Type: application/problem+json`)**. Do **not** wrap every success response in a `{ success: true, data }` envelope unless maintaining backward compatibility with an existing legacy client contract.

## Use When

Define shared success payload shapes, error representations, correlation IDs, and pagination metadata across independently implemented HTTP endpoints.

## Avoid When

Avoid returning `200 OK` with failure bodies, inventing redundant `{ success: true }` wrappers on greenfield REST APIs, exposing stack traces/SQL/internal paths, or mixing pagination styles without a versioned contract.

### Success Responses (Direct Resource Bodies)

Return the resource directly for single-item responses (`200 OK`, `201 Created` with `Location` header, `204 No Content` for empty deletes) and a structured collection object with `items` + cursor metadata for lists:

```json
// GET /v1/users/usr_123 -> 200 OK (Content-Type: application/json)
{
  "id": "usr_123",
  "name": "Ada Lovelace",
  "createdAt": "2026-09-01T12:00:00Z"
}
```

```json
// GET /v1/users?limit=20&cursor=eyJpZCI6InVzcl8xMjMifQ -> 200 OK
{
  "items": [{ "id": "usr_124", "name": "Grace Hopper" }],
  "nextCursor": "eyJpZCI6InVzcl8xMjQifQ",
  "hasMore": true
}
```

### Error Responses (RFC 9457 `application/problem+json`)

```typescript
export interface ProblemDetails {
  type: string;       // Stable URI identifying the problem class
  title: string;      // Short human-readable summary (constant per type)
  status: number;     // Mirrors the HTTP status code
  detail?: string;    // Safe occurrence-specific explanation
  instance?: string;  // URI of this specific occurrence (e.g., request path)
  requestId?: string; // Correlation ID for support & tracing
  errors?: Array<{ field: string; message: string }>; // Validation details
}

export function sendProblem(res: Response, problem: ProblemDetails) {
  res
    .status(problem.status)
    .type('application/problem+json')
    .json(problem);
}
```

```json
// 422 Unprocessable Content (Content-Type: application/problem+json)
{
  "type": "https://api.example.com/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "One or more request fields failed validation.",
  "instance": "/v1/users",
  "requestId": "req_01J9X4K2M",
  "errors": [
    { "field": "email", "message": "Must be a valid email address" }
  ]
}
```

> **Legacy Compatibility Only:** Only emit `{ success, data, error }` wrapper envelopes when an existing published API version or mobile client explicitly mandates that wire format.

### Pagination Selection

| Type | Best For | Trade-offs |
|------|----------|------------|
| **Cursor / Keyset** | Default for APIs, >10K rows, live/mutating collections | Consistent `O(limit)` performance, no skip drift; cannot jump directly to page N |
| **Offset** | Small (<10K), static admin tables needing arbitrary page numbers | `O(offset + limit)` scan cost; duplicates/skips when rows change |

### Anti-Patterns

| Don't | Do |
|-------|----|
| Wrap every `2xx` payload in `{ success: true, data }` | Return the resource body directly with native HTTP status codes |
| Return `200 OK` with `{ error: "..." }` | Return `4xx`/`5xx` with `application/problem+json` (RFC 9457) |
| Leak stack traces, SQL errors, or internal paths | Map internal faults to safe problem `type` + `requestId` |
| Omit correlation IDs in error payloads | Include `requestId` / `X-Request-Id` on every response |

## Trade-offs

Direct resource bodies align with HTTP semantics, caching, and OpenAPI/SDK code generation, while relying on clients to inspect HTTP status codes and `Content-Type`. Legacy envelopes simplify naive clients that ignore HTTP statuses at the cost of redundant nesting and broken standards interoperability.

## Verification

Contract-test `200`/`201`/`204` success bodies and `400`/`401`/`403`/`404`/`409`/`422`/`429`/`500` error responses; verify `Content-Type: application/problem+json`, `X-Request-Id` correlation, secret/stack redaction, and cursor pagination edge cases (empty list, final page, invalid cursor).

## Related

| File | When to Read |
|------|-------------|
| [rest.md](rest.md) | HTTP methods, idempotency, and status codes |
| [rate-limiting.md](rate-limiting.md) | `429` Problem Details and `Retry-After` headers |
| [SKILL.md](../SKILL.md) | Full API architecture decision framework |
