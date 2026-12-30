---
name: mcp-builder
description: This skill should be used when the user asks to design, implement, review, or evaluate a Model Context Protocol server and its tools.
metadata:
  id: mcp-builder
  schema_version: "2.0.0"
  type: knowledge
  category: agentic
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["build an MCP server", "design MCP tools", "review an MCP server", "evaluate MCP tool usability"]
  negative_triggers: ["call an existing MCP tool", "manage configured MCP servers", "design a non-MCP HTTP API"]
  coordinates_with: [mcp-management, api-architect, typescript-expert, python-pro]
  capabilities: ["MCP capability design", "tool contract review", "server implementation guidance", "evaluation design"]
  platforms: [linux, macos, windows]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# MCP Builder

Build Model Context Protocol servers targeting the `2025-11-25` specification with official TypeScript (`@modelcontextprotocol/sdk`) or Python (`mcp` / `FastMCP`) SDKs, Streamable HTTP or `stdio` transports, OAuth 2.1 + RFC 9728 authorization, typed tool annotations, and structured outputs.

## Workflow

1. Identify client workflows, trust boundaries, and required protocol primitives (Tools, Resources, Prompts, plus `2025-11-25` Elicitation, Roots, Sampling, or Tasks).
2. Select `stdio` for local process-managed tools or **Streamable HTTP** (never deprecated HTTP+SSE) for remote deployments.
3. Define narrow tools with strict `inputSchema`, `outputSchema` (`structuredContent`), explicit `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), and bounded responses.
4. Enforce OAuth 2.1 + RFC 9728 Protected Resource Metadata, `Origin` header validation (DNS rebinding defense), server-side authorization, cancellation, and redacted errors.
5. Keep `stdio` stdout strictly protocol-only (route all logs to `stderr`) and verify protocol + task evaluations before release.

## LLM Red Flags

- Writing `console.log()` or `print()` to `stdout` on a `stdio` server (corrupts JSON-RPC framing—log exclusively to `stderr`).
- Exposing Streamable HTTP without validating the `Origin` header (DNS rebinding RCE) or binding remotely without OAuth 2.1 + RFC 9728 audience/issuer validation.
- Omitting tool `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`) or returning unstructured walls of text when `outputSchema` + `structuredContent` applies.
- Implementing the deprecated dual-endpoint HTTP+SSE transport instead of `2025-11-25` Streamable HTTP.
- Skipping explicit `isError: true` tool error responses or leaking raw stack traces and tokens in error payloads.

## Routing

| Concern | Read |
|---|---|
| Server boundary, transport & OAuth 2.1 | [design-principles.md](rules/design-principles.md) |
| Server scaffolding quickstart | [quickstart.md](rules/quickstart.md) |
| TypeScript SDK (`McpServer`) implementation | [typescript-implementation.md](rules/typescript-implementation.md) |
| Python SDK (`FastMCP`) implementation | [python-implementation.md](rules/python-implementation.md) |
| Primitives, annotations, Elicitation, Roots, Sampling, Tasks | [best-practices.md](rules/best-practices.md) |
| Client task evaluation | [evaluation.md](rules/evaluation.md) |
| Cross-cutting release gate | [engineering-spec.md](rules/engineering-spec.md) |

Route discovery, inspection, and safe invocation of existing servers to `mcp-management`.
