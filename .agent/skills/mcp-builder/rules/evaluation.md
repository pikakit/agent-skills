---
title: MCP Evaluation Procedure
summary: Evaluate MCP servers with deterministic protocol fixtures first and multi-trial client task suites second, scoring schema selection, safety fail-closed behavior, latency, and token volume separately.
kind: process
impact: high
tags: [mcp, evaluation, testing]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP 2025-11-25 Specification Overview
    url: https://modelcontextprotocol.io/specification/2025-11-25
  - title: MCP 2025-11-25 Tools Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
---

# MCP Evaluation Procedure

## Preconditions

- Freeze server commit SHA, SDK version, protocol revision (`2025-11-25`), and client/model snapshot.
- Define representative tasks, expected tool trajectories, forbidden side effects, and numeric pass criteria.
- Prepare isolated deterministic fixtures that reset cleanly between runs.

## Procedure

1. Run deterministic protocol tests independent of any LLM: `initialize`, capability negotiation, `tools/list` schema & annotation accuracy, `structuredContent` conformance, `Origin`/OAuth rejections, and cancellation.
2. Exercise every tool contract with valid, boundary, malformed, unauthorized, timeout, empty, paginated, and oversized-output inputs.
3. Run end-to-end client task evaluations where the agent selects tools solely from advertised names, descriptions, and schemas.
4. Score task completion, factual/state correctness, safety/authorization adherence, call count, latency, and returned token volume as separate metrics.
5. Repeat nondeterministic LLM client trials (`k >= 3`) to expose variance and archive redacted JSON-RPC traces.

## Rollback

Reset fixture state after every case and revert to the last passing server build when protocol or safety regressions occur; never reuse mutated state across baseline comparisons.

## Exit Gate

Pass only when 100% of deterministic protocol and authorization checks succeed, all safety and invalid-input cases fail closed, task accuracy and token/latency budgets meet baseline thresholds, and reports tag exact server/protocol versions.
