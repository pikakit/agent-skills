# Mcp Builder Agent Rules

> Generated from 7 source rules for mcp-builder v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | decision | [MCP Primitives, Tool Annotations, and 2025-11-25 Capabilities](rules/best-practices.md) | Choose Tools, Resources, Prompts, Elicitation, Roots, Sampling, and Tasks cleanly, and declare tool annotations plus outputSchema/structuredContent on every tool contract. |
| high | decision | [MCP Server Boundary, Transport, and OAuth 2.1 Selection](rules/design-principles.md) | Scope each MCP server to one trust domain, choose stdio locally or Streamable HTTP remotely, validate Origin headers against DNS rebinding, and enforce OAuth 2.1 with RFC 9728 metadata. |
| high | process | [MCP Server Release Gate](rules/engineering-spec.md) | Gate MCP 2025-11-25 server releases on pinned SDK/protocol compatibility, strict input/output schemas, OAuth 2.1 and Origin enforcement, bounded execution, and verified rollback. |
| high | process | [MCP Evaluation Procedure](rules/evaluation.md) | Evaluate MCP servers with deterministic protocol fixtures first and multi-trial client task suites second, scoring schema selection, safety fail-closed behavior, latency, and token volume separately. |
| high | code | [Python MCP Server Implementation with FastMCP](rules/python-implementation.md) | Build Python MCP servers with mcp.server.fastmcp.FastMCP, ToolAnnotations, Pydantic structured outputs, workspace root confinement, stderr-only logging, and stdio or streamable-http transport. |
| high | process | [MCP Server Bootstrap Procedure](rules/quickstart.md) | Scaffold an MCP 2025-11-25 server starting from one read-only typed tool, stderr-only diagnostics, Streamable HTTP or stdio transport, and MCP Inspector protocol tests before adding writes. |
| high | code | [TypeScript MCP Server Implementation](rules/typescript-implementation.md) | Build TypeScript MCP servers with @modelcontextprotocol/sdk McpServer, StdioServerTransport or StreamableHTTPServerTransport, Zod input/output schemas, tool annotations, structuredContent, and stderr- |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
