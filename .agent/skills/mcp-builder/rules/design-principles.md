---
title: MCP Server Boundary, Transport, and OAuth 2.1 Selection
summary: Scope each MCP server to one trust domain, choose stdio locally or Streamable HTTP remotely, validate Origin headers against DNS rebinding, and enforce OAuth 2.1 with RFC 9728 metadata.
kind: decision
impact: high
tags: [mcp, protocol-design, transport, oauth]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP 2025-11-25 Specification Overview
    url: https://modelcontextprotocol.io/specification/2025-11-25
  - title: MCP 2025-11-25 Transports Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
  - title: MCP 2025-11-25 Authorization Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
  - title: RFC 9728 OAuth 2.0 Protected Resource Metadata
    url: https://datatracker.ietf.org/doc/html/rfc9728
---

# MCP Server Boundary, Transport, and OAuth 2.1 Selection

## Decision

Place one MCP server boundary around one security and operational domain. Use **`stdio`** for local process-managed integrations and **Streamable HTTP** (single MCP endpoint supporting `POST` JSON-RPC + optional `GET` SSE stream, `MCP-Protocol-Version`, and `Mcp-Session-Id`) for remote deployments—never deprecated HTTP+SSE. Protect remote HTTP servers with **OAuth 2.1** (PKCE + RFC 9728 Protected Resource Metadata + RFC 8707 audience binding) and strict `Origin` validation.

## Use When

- Grouping capabilities that share ownership, credentials, tenant boundary, and release lifecycle.
- Serving remote clients over HTTPS with `/.well-known/oauth-protected-resource` (RFC 9728) pointing clients to the authorization server and validating `iss`, `aud`, `exp`, and scopes on every request.
- Binding local Streamable HTTP servers strictly to `127.0.0.1` and rejecting unexpected `Origin` headers to prevent DNS rebinding attacks.

## Avoid When

- Building a single kitchen-sink MCP server combining unrelated credentials or write privileges.
- Shipping the legacy two-endpoint HTTP+SSE transport from pre-2025 specs.
- Forwarding unvalidated client bearer tokens blindly to downstream APIs (confused-deputy / token passthrough violation—always validate audience and exchange/scope tokens properly).
- Writing diagnostic logs to `stdout` on `stdio` servers (breaks JSON-RPC message framing).

## Trade-offs

Fewer servers reduce client configuration overhead but widen blast radius and credential coupling. Streamable HTTP supports stateless or sessionful horizontal scaling and standard HTTPS/OAuth 2.1 infrastructure, whereas `stdio` avoids network listeners for local desktop/CLI tools.

## Verification

Test `initialize` version negotiation (`2025-11-25`), rejected `Origin` headers (HTTP 403), missing/invalid/wrong-audience OAuth bearer tokens (`WWW-Authenticate` pointing to `resource_metadata`), session expiry (`404` on unknown `Mcp-Session-Id`), and zero non-protocol bytes on `stdio` stdout.
