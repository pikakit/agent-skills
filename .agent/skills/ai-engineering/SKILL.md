---
name: ai-engineering
description: Build LLM and AI agent features with modern SDKs, structured outputs, tool loops, hybrid RAG, evals, and injection defense.
metadata:
  id: ai-engineering
  schema_version: "2.0.0"
  type: knowledge
  category: agentic
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["build an LLM or AI agent feature", "design structured outputs and tool calling", "implement hybrid RAG retrieval", "write LLM evals and regression gates", "defend against prompt injection"]
  negative_triggers: ["generate Midjourney or Flux image prompts", "build a standalone MCP server protocol layer", "configure generic CRUD APIs without LLM calls"]
  coordinates_with: [mcp-builder, context-engineering, security-scanner, test-architect]
  capabilities: [llm-sdk-integration, structured-outputs, tool-use-design, rag-retrieval, llm-evals, prompt-injection-defense]
  platforms: [typescript, python, edge, cloud]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# AI Engineering

Ship deterministic, cost-bounded, verifiable LLM features by pairing current provider SDKs with schema-constrained outputs, isolated tool execution, hybrid retrieval, regression evals, and strict untrusted-data boundaries.

## Core Principles

1. **Deterministic Boundaries Around Stochastic Models**: Enforce strict JSON Schema decoding plus runtime validation (`Zod` / `Pydantic`) on every machine-consumed output and tool call.
2. **Bounded Autonomy**: Every agent loop requires hard caps on steps, tokens, wall-clock duration (`AbortSignal`), and spend, plus deterministic fallbacks when tools fail.
3. **Evidence-Grounded Retrieval**: Scope retrieval by tenant/ACL metadata before scoring, combine lexical + dense signals, and require abstention when retrieved context lacks support.
4. **Eval-Gated Iteration**: Version prompts, schemas, and model snapshots together; gate changes on deterministic assertions first and calibrated judges second.
5. **Untrusted Data Isolation**: Treat user text, retrieved documents, and tool outputs as data—never instructions—and enforce authorization strictly in application code.

## Workflow

1. Confirm target model family, SDK version, latency/cost budgets, data classification, and allowed side effects.
2. Design the smallest contract: single structured call first, then deterministic workflow, then bounded tool loop only if branching cannot be predetermined.
3. Implement schema-constrained decoding, prompt caching for static prefixes, streaming cancellation, and redacted telemetry.
4. Add hybrid retrieval with pre-filtering and citation grounding when external knowledge is needed.
5. Enforce untrusted-content delimiters, per-turn least-privilege tools, and egress redaction.
6. Run golden-dataset evals and adversarial injection tests in CI before promoting prompt or model changes.

## LLM Red Flags

- Using deprecated SDKs (`openai.ChatCompletion`, `@google/generative-ai`) instead of OpenAI Responses API, Google `@google/genai`, Anthropic Messages, or Vercel AI SDK.
- Running raw `JSON.parse()` on unconstrained LLM text without strict schema decoding and runtime validation.
- Shipping unbounded agent loops with no step cap, token/dollar budget, idempotency key, or `AbortSignal` cancellation.
- Using LLM-as-judge without deterministic pre-checks, fixed rubrics, or pairwise position-swap de-biasing.
- Concatenating untrusted web, document, or tool text directly into system prompts or giving models ambient write/delete permissions.

## Resource Map (5 Rules)

Load only the rule matching the active concern; compact manifest in [AGENTS.md](AGENTS.md).

| File | Focus |
|---|---|
| [sdk-and-structured-outputs.md](rules/sdk-and-structured-outputs.md) | Modern SDKs, strict JSON Schema decoding, prompt caching, streaming cancellation |
| [tool-use-and-agent-loops.md](rules/tool-use-and-agent-loops.md) | Minimal tool schemas, bounded step/spend loops, idempotency, failure fallbacks |
| [rag-and-hybrid-retrieval.md](rules/rag-and-hybrid-retrieval.md) | Structure-aware chunking, ACL pre-filters, BM25 + vector RRF, citation abstention |
| [llm-evals-and-regression.md](rules/llm-evals-and-regression.md) | Golden datasets, deterministic assertions, calibrated judge swap, CI gates |
| [prompt-injection-and-guardrails.md](rules/prompt-injection-and-guardrails.md) | Data boundary tagging, indirect injection defense, least-privilege tools, redaction |

## Boundaries

- Route standalone MCP server protocol implementation to `mcp-builder`, prompt/context budget mechanics to `context-engineering`, and broad application threat audits to `security-scanner`.
