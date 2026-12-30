# Mcp Management Agent Rules

> Generated from 3 source rules for mcp-management v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [MCP Client Discovery, Inspection, and Invocation](rules/cli-usage.md) | Inspect configured MCP servers through the active client interface, audit tool definitions against poisoning or list_changed rug-pulls, isolate per-server credentials, and gate side effects. |
| high | process | [MCP Invocation Safety Gate](rules/engineering-spec.md) | Enforce a fail-closed MCP 2025-11-25 invocation gate covering credential isolation, anti-poisoning schema inspection, local argument validation, explicit side-effect consent, and redacted tracing. |
| high | reference | [MCP 2025-11-25 Protocol and Transport Reference](rules/protocol.md) | Negotiate MCP 2025-11-25 capabilities cleanly, distinguish Streamable HTTP from deprecated HTTP+SSE, enforce header/session rules, and separate protocol errors from isError tool failures. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
