---
title: MCP Server Release Gate
summary: Gate MCP 2025-11-25 server releases on pinned SDK/protocol compatibility, strict input/output schemas, OAuth 2.1 and Origin enforcement, bounded execution, and verified rollback.
kind: process
impact: high
tags: [mcp, protocol, release, security]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP 2025-11-25 Specification Overview
    url: https://modelcontextprotocol.io/specification/2025-11-25
  - title: MCP 2025-11-25 Authorization Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
---

# MCP Server Release Gate

## Preconditions

- Pin the MCP specification revision (`2025-11-25`) and official SDK version in lockfiles.
- Document target clients, transport (`stdio` or Streamable HTTP), trust boundary, OAuth scopes/audience, and permitted side effects.
- Record the prior known-good release artifact for rollback.

## Procedure

1. Verify every tool, resource, and prompt exposes minimal scope, strict `inputSchema`, `outputSchema`/`structuredContent` (where structured), and truthful `annotations`.
2. Verify server-side input validation, authorization at the protected resource, OAuth 2.1 + RFC 9728 metadata (remote HTTP), and `Origin` header validation.
3. Verify hard bounds on runtime, output size, pagination, retries, concurrency, and cancellation/Tasks handling.
4. Confirm `stdio` emits zero non-protocol logs on `stdout` and all errors return redacted, actionable payloads (`isError: true` vs JSON-RPC error).
5. Execute deterministic protocol fixtures and representative client task evaluations against the release artifact.

## Rollback

Restore the previous compatible server artifact and configuration immediately if client negotiation, authorization checks, or safety/reliability evaluations regress.

## Exit Gate

Pass only when protocol and security fixtures succeed, schemas match live runtime output, destructive actions enforce server-side consent/Elicitation, logs contain zero secrets, and rollback is verified.
