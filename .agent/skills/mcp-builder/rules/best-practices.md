---
title: MCP Primitives, Tool Annotations, and 2025-11-25 Capabilities
summary: Choose Tools, Resources, Prompts, Elicitation, Roots, Sampling, and Tasks cleanly, and declare tool annotations plus outputSchema/structuredContent on every tool contract.
kind: decision
impact: high
tags: [mcp, tool-design, elicitation, tasks]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP 2025-11-25 Tools Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
  - title: MCP 2025-11-25 Elicitation Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation
  - title: MCP 2025-11-25 Roots Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/client/roots
  - title: MCP 2025-11-25 Sampling Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/client/sampling
  - title: MCP 2025-11-25 Tasks Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/tasks
---

# MCP Primitives, Tool Annotations, and 2025-11-25 Capabilities

## Decision

Expose the smallest coherent workflow primitive and match every interaction to the `2025-11-25` MCP capability designed for it:
- **Tools** (model-controlled actions/queries): declare strict `inputSchema`, machine-readable `outputSchema` returning `structuredContent`, and accurate `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`).
- **Resources** (application-controlled addressable data): expose URI-addressed read context (`resource://...`) with explicit MIME types and pagination/subscriptions.
- **Prompts** (user-invoked reusable templates): expose discoverable slash/workflow templates with typed arguments.
- **Elicitation** (`elicitation/create`): request structured user input or interactive confirmation (form or URL mode) mid-execution only after verifying the client advertised `elicitation` capability.
- **Roots** (`roots/list`): query client-declared workspace boundaries instead of accepting unrestricted filesystem paths.
- **Sampling** (`sampling/createMessage`): ask the client's LLM for a nested completion only when negotiated, keeping token caps and human approval explicit.
- **Tasks** (long-running durable work): return a task handle (`working` → `completed`/`failed`/`cancelled`) for multi-minute operations instead of holding HTTP requests open indefinitely.

## Use When

- Clients need typed JSON results alongside a compact human-readable text block (`structuredContent` + `content`).
- A server needs explicit user approval or missing parameters via Elicitation rather than failing with prose instructions.
- Operations exceed normal request timeouts and benefit from `2025-11-25` Tasks status polling and cancellation.

## Avoid When

- Wrapping every low-level REST CRUD endpoint 1:1 instead of task-coherent tools.
- Relying on tool `annotations` as an authorization boundary (annotations are untrusted UI hints—enforce permissions server-side).
- Calling Elicitation, Roots, or Sampling without checking the client's negotiated `capabilities` during `initialize`.
- Returning megabyte logs, raw secrets, or unpaginated tables inside tool `content`.

## Trade-offs

Coarser workflow tools cut LLM round-trips and token cost but widen permissions; finer tools improve auditability at the cost of extra discovery steps. Declaring `outputSchema` adds slight schema maintenance but eliminates brittle text parsing by clients.

## Verification

Verify an unfamiliar client can select and invoke each tool from its schema and annotations alone. Test `structuredContent` conformance against `outputSchema`, graceful fallback when clients lack `elicitation`/`roots`/`tasks`, pagination cursors, and bounded output sizes.
