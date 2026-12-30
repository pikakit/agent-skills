---
title: Google ADK v1.x Release Gate
summary: Gate Google ADK Python releases on pinned google-adk versions, deterministic workflow boundaries, before_tool_callback authorization, passing adk eval scores, and verified revision rollback.
kind: process
impact: high
tags: [google-adk, agents, release, governance]
applies_to: [google-adk-python]
last_reviewed: "2026-12-30"
sources:
  - title: Google Agent Development Kit Documentation
    url: https://google.github.io/adk-docs/
  - title: Google ADK Deployment Overview
    url: https://google.github.io/adk-docs/deploy/
---

# Google ADK v1.x Release Gate

## Preconditions

- Pin Python, `google-adk`, `google-genai`, and model snapshots in `pyproject.toml` and lockfile.
- Document `root_agent` topology, `session.state` key ownership (`temp:` / `user:` / `app:`), tool permissions, and `LoopAgent` iteration caps.
- Provision API keys or Vertex AI IAM via platform secret management / Workload Identity.

## Procedure

1. Verify workflow structure uses the simplest primitive (`LlmAgent`, `SequentialAgent`, `ParallelAgent`, or bounded `LoopAgent`) with disjoint `output_key` ownership.
2. Verify every mutating `FunctionTool` and filtered `MCPToolset` enforces authorization and validation in `before_tool_callback` and tool code.
3. Run deterministic `InMemoryRunner` tests covering valid, malformed, denied, timeout, and `max_iterations` paths.
4. Run `adk eval` against versioned golden evalsets and compare tool trajectory and response scores to the production baseline.
5. Verify production session persistence (`DatabaseSessionService` or `VertexAiSessionService`), redacted OpenTelemetry traces, and gradual traffic rollout.

## Rollback

Revert to the prior immutable Cloud Run revision or Agent Engine version and disable faulty tools if `adk eval`, error rate, safety, latency, or token spend regresses.

## Exit Gate

Pass only when `InMemoryRunner` and `adk eval` checks succeed, callback authorization fails closed, secrets are externalized, traces redact sensitive fields, and rollback is verified.
