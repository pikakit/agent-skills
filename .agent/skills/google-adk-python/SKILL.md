---
name: google-adk-python
description: This skill should be used when the user asks to design a Python agent with Google ADK, compose ADK agents, or expose typed ADK tools.
metadata:
  id: google-adk-python
  schema_version: "2.0.0"
  type: knowledge
  category: agentic
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["build a Python agent with Google ADK", "compose Google ADK agents", "create a typed ADK tool"]
  negative_triggers: ["write general Python code", "build an agent with another framework", "configure a generic REST API"]
  coordinates_with: [python-pro, api-architect, observability]
  capabilities: ["ADK agent selection", "typed tool design", "multi-agent composition", "deployment planning"]
  platforms: [linux, macos, windows, google-cloud]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Google ADK Python

Build modular, testable Python agents with `google-adk` v1.x using `LlmAgent` / `Agent`, deterministic workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`), `FunctionTool` / `MCPToolset`, `ToolContext` + `session.state`, `before_tool_callback` policy enforcement, and `InMemoryRunner` / `adk eval` verification.

## Workflow

1. Define the agent objective, `output_key` state schema, termination condition, and tool authorization boundary.
2. Start with a single `LlmAgent` (or `Agent`); escalate to `SequentialAgent`, `ParallelAgent`, or `LoopAgent(max_iterations=...)` only when deterministic orchestration is needed.
3. Expose typed Python tools (`FunctionTool` / plain typed functions with `ToolContext`) and remote capabilities (`MCPToolset`), enforcing access control in `before_tool_callback`.
4. Test locally with `InMemoryRunner`, interactive `adk web`, and golden-dataset `adk eval` before deploying.
5. Deploy immutable builds via `adk deploy cloud_run` or Vertex AI Agent Engine (`adk deploy agent_engine`) with managed session storage and secret manager credentials.

## LLM Red Flags

- Running an unbounded `LoopAgent` without `max_iterations` and an explicit `tool_context.actions.escalate = True` exit condition.
- Relying on natural-language `instruction` text for tool authorization instead of enforcing checks in `before_tool_callback` and tool code.
- Storing raw secrets, unredacted PII, or unnamespaced keys in `session.state` instead of scoped `temp:` / `user:` / `app:` prefixes and secret managers.
- Using multi-agent LLM delegation (`sub_agents`) where a deterministic `SequentialAgent` + `output_key` pipeline is faster and predictable.
- Shipping `InMemorySessionService` to multi-instance Cloud Run production (loses session state across container restarts/replicas).
- Skipping `adk eval` golden evalsets and `InMemoryRunner` fixture tests before release.

## Routing

| Concern | Read |
|---|---|
| Typed tools, `ToolContext`, `MCPToolset`, `before_tool_callback` | [tools.md](rules/tools.md) |
| `LlmAgent`, `SequentialAgent`, `ParallelAgent`, `LoopAgent`, `output_key` | [multi-agent.md](rules/multi-agent.md) |
| `InMemoryRunner`, `adk web`, `adk eval`, Cloud Run & Agent Engine deploy | [deployment.md](rules/deployment.md) |
| Cross-cutting ADK v1.x release gate | [engineering-spec.md](rules/engineering-spec.md) |
