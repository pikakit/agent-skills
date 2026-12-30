---
title: MCP Server Bootstrap Procedure
summary: Scaffold an MCP 2025-11-25 server starting from one read-only typed tool, stderr-only diagnostics, Streamable HTTP or stdio transport, and MCP Inspector protocol tests before adding writes.
kind: process
impact: high
tags: [mcp, bootstrap, quickstart]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP Build a Server Guide
    url: https://modelcontextprotocol.io/docs/develop/build-server
  - title: MCP 2025-11-25 Lifecycle Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle
---

# MCP Server Bootstrap Procedure

## Preconditions

- Select the official TypeScript (`@modelcontextprotocol/sdk`) or Python (`mcp`) SDK supporting protocol revision `2025-11-25` and lock dependency versions.
- Choose `stdio` (local process) or **Streamable HTTP** (remote HTTPS) based on the deployment boundary.
- Define one read-only capability and an isolated deterministic fixture for the first vertical slice.

## Procedure

1. Initialize the project (`npm`/`pnpm` or `uv init`) and pin the official MCP SDK plus schema validator (`zod` or `pydantic`).
2. Implement the core domain logic as a pure, transport-free function with strict bounds and explicit errors.
3. Register one read-only tool with `inputSchema`, `outputSchema`, `structuredContent`, and `annotations` (`readOnlyHint: true`).
4. Configure all logging strictly to `stderr` for `stdio`; for Streamable HTTP, configure `Origin` validation, `127.0.0.1` binding (local) or TLS + OAuth 2.1 RFC 9728 metadata (remote).
5. Run protocol integration tests (and MCP Inspector) verifying `initialize`, `tools/list`, `tools/call`, invalid argument errors (`isError: true`), cancellation, and clean shutdown.
6. Introduce write/mutating tools, Elicitation confirmations, or long-running Tasks only after the read-only slice and authorization middleware pass.

## Rollback

Revert the new capability registration and lockfile diff to the last passing commit, and delete any temporary fixture data only inside the isolated test directory.

## Exit Gate

Pass when a `2025-11-25` client initializes, discovers schemas/annotations, invokes the tool with valid `structuredContent`, rejects malformed inputs safely, cancels cleanly, and emits zero non-protocol output on `stdio` stdout.
