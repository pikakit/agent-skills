---
title: Tool Use and Bounded Agent Loops
summary: Design minimal strict tool schemas with hard step, token, time, and dollar budgets, idempotency keys for side effects, and deterministic fallbacks when tools fail.
kind: reference
impact: high
tags: [ai-engineering, tool-calling, agents, reliability]
applies_to: [typescript, python, edge, cloud]
last_reviewed: "2026-12-30"
sources:
  - title: Vercel AI SDK Tools and Tool Calling
    url: https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling
  - title: OpenAI Function Calling Guide
    url: https://platform.openai.com/docs/guides/function-calling
  - title: Anthropic Tool Use Overview
    url: https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview
---

# Tool Use and Bounded Agent Loops

## Guidance

### 1. Minimal, Unambiguous Tool Schemas

- Expose only the tools needed for the active workflow step—large overlapping tool catalogs degrade selection accuracy and bloat prompt tokens.
- Prefer narrow, flat JSON Schemas with explicit enums, bounds (`min`/`max`/`maxLength`), and concise field descriptions; reject extra properties (`additionalProperties: false` / `z.strictObject`).
- Separate read-only retrieval tools from state-mutating tools so approval policies and retry rules apply cleanly.
- Return compact, structured tool results (`{ status, items, nextCursor }`) rather than raw megabyte payloads or full database dumps.

### 2. Hard Execution Budgets (Non-Negotiable)

Every tool-calling loop must enforce four independent stop conditions in application code:

| Guard | Purpose | Enforcement |
|---|---|---|
| **Step limit** | Stop reasoning/tool cycles | Explicit `stopWhen: stepCountIs(N)` / loop counter (`N` typically 3–10) |
| **Token & dollar ceiling** | Prevent runaway context growth | Accumulate `usage.inputTokens + outputTokens` per turn; halt before next model call |
| **Wall-clock deadline** | Bound user wait & worker runtime | Combined `AbortSignal.any([requestSignal, AbortSignal.timeout(ms)])` per run and per tool |
| **Duplicate-call breaker** | Catch stuck retry loops | Hash `(toolName, canonicalArgs)`; abort or inject corrective error after 2 identical failures |

### 3. Idempotent Side Effects and Approval Gates

- Require a deterministic `idempotencyKey` (derived from `runId + stepIndex + canonicalTarget`) on every write, billing, email, or external API mutation so retries cannot double-execute.
- Never trust model-supplied `userId`, `tenantId`, or `role` arguments for authorization—inject authenticated identity from server context outside the tool schema.
- Pause and require explicit human confirmation (out-of-band UI or signed approval token) before destructive, financial, or irreversible external actions.

### 4. Deterministic Fallbacks on Tool Failure

- Distinguish **recoverable input errors** (invalid filter, missing record → return structured `{ ok: false, error, hint }` so the model can adjust once) from **system/auth failures** (401/403, upstream 5xx after bounded backoff → terminate or degrade cleanly without exposing stack traces).
- When a step or spend cap trips, return a partial structured status (`status: "budget_exceeded"`, completed steps, remaining work) rather than silently fabricating a final answer.
- Emit one structured trace span per model call and tool invocation with `run_id`, `step`, `tool_name`, `latency_ms`, `tokens`, and redacted argument summaries.
