---
title: ADK FunctionTool, ToolContext, MCPToolset, and Callbacks
summary: Implement typed Google ADK tools with FunctionTool, ToolContext state access, MCPToolset for external MCP servers, and before_tool_callback to enforce authorization and policy guardrails in code.
kind: code
impact: high
tags: [google-adk, tools, callbacks, mcp]
applies_to: [google-adk-python]
last_reviewed: "2026-12-30"
sources:
  - title: Google ADK Function Tools
    url: https://google.github.io/adk-docs/tools/function-tools/
  - title: Google ADK MCP Tools
    url: https://google.github.io/adk-docs/tools/mcp-tools/
  - title: Google ADK Callbacks
    url: https://google.github.io/adk-docs/callbacks/
---

# ADK FunctionTool, ToolContext, MCPToolset, and Callbacks

ADK auto-generates tool declarations from Python type annotations and docstrings, injects `ToolContext` automatically (hidden from the model schema), integrates external MCP servers via `MCPToolset`, and enforces hard guardrails via `before_tool_callback`.

## Incorrect

```python
# BAD: untyped args, trusts model-supplied tenant_id, no callback guardrail, raises raw DB errors
from google.adk.agents import Agent

def delete_customer(customer_id, tenant_id):
    return database.delete(tenant_id, customer_id)  # Model can spoof tenant_id!

agent = Agent(
    name="support_agent",
    model="gemini-2.5-flash",
    instruction="Only delete customers belonging to the current tenant.",
    tools=[delete_customer],
)
```

Trusting natural-language instructions or model-supplied `tenant_id` enables cross-tenant deletion; missing return schemas and docstrings degrade tool selection.

## Correct

```python
from typing import Any
from google.adk.agents import LlmAgent
from google.adk.tools import BaseTool, FunctionTool, ToolContext
from google.adk.tools.mcp_tool import MCPToolset, StreamableHTTPConnectionParams

def archive_customer(customer_id: str, tool_context: ToolContext) -> dict[str, Any]:
    """Archive a customer record belonging to the authenticated session tenant.

    Args:
        customer_id: Non-empty customer identifier to archive.
    Returns:
        Structured status dictionary with archived flag.
    """
    tenant_id = tool_context.state.get("user:tenant_id")
    if not tenant_id or not customer_id.strip():
        return {"status": "error", "message": "Missing tenant context or customer_id."}
    archived = database.archive_once(tenant_id=tenant_id, customer_id=customer_id.strip())
    tool_context.state["temp:last_archived_customer"] = customer_id.strip()
    return {"status": "ok", "customer_id": customer_id.strip(), "archived": archived}

def enforce_tool_policy(
    tool: BaseTool,
    args: dict[str, Any],
    tool_context: ToolContext,
) -> dict[str, Any] | None:
    """Block privileged mutations unless session state carries explicit approval."""
    if tool.name == "archive_customer" and not tool_context.state.get("temp:delete_approved"):
        # Returning a dict short-circuits tool execution and passes the structured refusal back
        return {"status": "denied", "message": "Explicit user approval is required."}
    return None  # Allow execution to proceed

mcp_docs = MCPToolset(
    connection_params=StreamableHTTPConnectionParams(url="https://mcp.internal.example/mcp"),
    tool_filter=["search_runbooks", "get_incident"],  # Least-privilege tool allowlist
)

support_agent = LlmAgent(
    name="support_agent",
    model="gemini-2.5-flash",
    instruction="Help operators resolve tickets using verified tools only.",
    tools=[FunctionTool(func=archive_customer), mcp_docs],
    before_tool_callback=enforce_tool_policy,
)
```

- Always omit `ToolContext` from model-facing `Args:` descriptions—ADK injects it automatically at runtime.
- Return structured `dict` payloads (`{"status": "ok" | "error" | "denied", ...}`) rather than letting raw database exceptions leak internal details.
- Always pass an explicit `tool_filter` to `MCPToolset` to avoid exposing unintended remote tools.

## Verification

- Unit-test `archive_customer` and `enforce_tool_policy` with mock `ToolContext.state` covering approved, denied, missing-tenant, and duplicate calls.
- Run `InMemoryRunner` tests verifying `before_tool_callback` blocks unapproved tool invocations before touching the database and that `tool_filter` restricts exposed MCP tools.
