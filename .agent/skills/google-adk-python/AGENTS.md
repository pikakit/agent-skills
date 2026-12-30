# Google Adk Python Agent Rules

> Generated from 4 source rules for google-adk-python v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [ADK Local Verification, Evaluation, and Cloud Deployment](rules/deployment.md) | Verify Google ADK agents locally via InMemoryRunner, adk web, and adk eval before deploying immutable artifacts to Cloud Run or Vertex AI Agent Engine with persistent session services. |
| high | process | [Google ADK v1.x Release Gate](rules/engineering-spec.md) | Gate Google ADK Python releases on pinned google-adk versions, deterministic workflow boundaries, before_tool_callback authorization, passing adk eval scores, and verified revision rollback. |
| high | decision | [ADK Multi-Agent and Workflow Orchestration](rules/multi-agent.md) | Choose a single LlmAgent first, then compose SequentialAgent, ParallelAgent, or bounded LoopAgent with output_key and session.state templating instead of ad-hoc LLM routing. |
| high | code | [ADK FunctionTool, ToolContext, MCPToolset, and Callbacks](rules/tools.md) | Implement typed Google ADK tools with FunctionTool, ToolContext state access, MCPToolset for external MCP servers, and before_tool_callback to enforce authorization and policy guardrails in code. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
