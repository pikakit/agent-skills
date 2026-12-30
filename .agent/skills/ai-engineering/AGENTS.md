# Ai Engineering Agent Rules

> Generated from 5 source rules for ai-engineering v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [LLM Evals and CI Regression Gates](rules/llm-evals-and-regression.md) | Gate prompt, model, and retrieval changes on versioned golden datasets using deterministic assertions first, calibrated pairwise position-swapped judges second, and explicit CI thresholds. |
| critical | reference | [Prompt Injection Defense and Guardrails](rules/prompt-injection-and-guardrails.md) | Isolate untrusted user, web, and tool text with explicit data delimiters, enforce least-privilege per-turn tool scoping in code, and redact PII or secrets on egress. |
| high | code | [Modern LLM SDKs and Structured Outputs](rules/sdk-and-structured-outputs.md) | Use current provider SDKs with strict JSON Schema decoding, runtime Zod/Pydantic validation, prompt caching, and AbortSignal cancellation instead of deprecated clients or raw JSON.parse. |
| high | reference | [Tool Use and Bounded Agent Loops](rules/tool-use-and-agent-loops.md) | Design minimal strict tool schemas with hard step, token, time, and dollar budgets, idempotency keys for side effects, and deterministic fallbacks when tools fail. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [RAG and Hybrid Retrieval Architecture](rules/rag-and-hybrid-retrieval.md) | Use structure-aware chunking with mandatory tenant/ACL metadata pre-filtering, hybrid BM25 plus vector fusion with reranking, and strict citation-grounded abstention invariants. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
