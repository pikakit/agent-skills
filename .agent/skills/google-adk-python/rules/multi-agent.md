---
title: ADK Multi-Agent and Workflow Orchestration
summary: Choose a single LlmAgent first, then compose SequentialAgent, ParallelAgent, or bounded LoopAgent with output_key and session.state templating instead of ad-hoc LLM routing.
kind: decision
impact: high
tags: [google-adk, multi-agent, workflow-agents, state]
applies_to: [google-adk-python]
last_reviewed: "2026-12-30"
sources:
  - title: Google ADK Workflow Agents
    url: https://google.github.io/adk-docs/agents/workflow-agents/
  - title: Google ADK Multi-Agent Systems
    url: https://google.github.io/adk-docs/agents/multi-agents/
  - title: Google ADK LLM Agents
    url: https://google.github.io/adk-docs/agents/llm-agents/
---

# ADK Multi-Agent and Workflow Orchestration

## Decision

Start with one `LlmAgent` and narrow tools. Escalate to deterministic ADK workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) whenever control flow is known in advance, passing structured intermediate artifacts explicitly through `output_key` and `{state_key}` instruction injection rather than letting models converse freely.

```python
from google.adk.agents import LlmAgent, LoopAgent, ParallelAgent, SequentialAgent
from google.adk.tools import ToolContext

def approve_draft(tool_context: ToolContext) -> dict[str, str]:
    """Signal LoopAgent to stop iterating once quality criteria pass."""
    tool_context.actions.escalate = True
    return {"status": "approved"}

research_a = LlmAgent(name="docs_researcher", model="gemini-2.5-flash", output_key="docs_notes", ...)
research_b = LlmAgent(name="code_researcher", model="gemini-2.5-flash", output_key="code_notes", ...)

gather = ParallelAgent(name="gather_evidence", sub_agents=[research_a, research_b])

writer = LlmAgent(
    name="draft_writer",
    model="gemini-2.5-pro",
    instruction="Synthesize {docs_notes} and {code_notes}. Incorporate {review_feedback?}.",
    output_key="draft",
)
reviewer = LlmAgent(
    name="draft_reviewer",
    model="gemini-2.5-flash",
    instruction="Critique {draft}. Call approve_draft only when all checks pass.",
    tools=[approve_draft],
    output_key="review_feedback",
)

refine_loop = LoopAgent(name="refine_loop", sub_agents=[writer, reviewer], max_iterations=3)
root_agent = SequentialAgent(name="report_pipeline", sub_agents=[gather, refine_loop])
```

## Use When

- **`SequentialAgent`**: Stage B depends on Stage A's validated `output_key` (e.g., extract → validate → summarize).
- **`ParallelAgent`**: Independent read-only branches write to **disjoint** `output_key` names (`docs_notes` vs `code_notes`) before a downstream merger runs.
- **`LoopAgent`**: Iterative refine/critique requires a strict `max_iterations` ceiling AND an explicit programmatic exit (`tool_context.actions.escalate = True`).
- **`LlmAgent(sub_agents=[...])` coordinator**: Dynamic intent routing genuinely depends on user request semantics, with clear distinct `description` fields on each specialist.

## Avoid When

- Splitting one prompt into multiple `sub_agents` that share identical permissions, model, and context.
- Letting parallel branches write to the same `session.state` key (causes race conditions and silent overwrites).
- Running a `LoopAgent` without `max_iterations` or relying solely on prose to stop looping.
- Delegating authorization decisions to LLM `transfer_to_agent` routing instead of server-side callbacks.

## Trade-offs

Deterministic workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) eliminate coordinator LLM hops, lower latency, and make traces auditable, while dynamic `LlmAgent` delegation handles open-ended multi-domain triage at higher token cost and routing variance.

## Verification

Run `InMemoryRunner` integration tests asserting exact `session.state` keys (`docs_notes`, `code_notes`, `draft`), `LoopAgent` termination both on `actions.escalate = True` and at `max_iterations`, optional `{key?}` missing-state handling, and failure isolation when one parallel branch errors.
