---
title: Prompt Injection Defense and Guardrails
summary: Isolate untrusted user, web, and tool text with explicit data delimiters, enforce least-privilege per-turn tool scoping in code, and redact PII or secrets on egress.
kind: reference
impact: critical
tags: [ai-engineering, security, prompt-injection, guardrails]
applies_to: [typescript, python, edge, cloud]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP LLM Prompt Injection Prevention Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
  - title: Anthropic Mitigating Jailbreaks and Prompt Injections
    url: https://docs.anthropic.com/en/docs/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks
  - title: OWASP Top 10 for Large Language Model Applications
    url: https://owasp.org/www-project-top-10-for-large-language-model-applications/
---

# Prompt Injection Defense and Guardrails

## Guidance

### 1. Strict Trust-Boundary Separation

- Keep immutable policy and role instructions exclusively in the `system` / `developer` channel; never interpolate user input, retrieved documents, emails, web pages, or tool outputs into system prompts.
- Wrap every untrusted payload in explicit, uniquely delimited data tags (e.g., `<untrusted_document source="kb-12">...</untrusted_document>`) and escape colliding closing tags before assembly.
- Assume prompt-level instructions alone can be bypassed; treat prompt hardening as defense-in-depth, never as a security boundary.

### 2. Indirect Prompt Injection via Tool Outputs and RAG

- Treat every tool return value (web fetch, database row, ticket body, MCP resource, PDF text) as potentially hostile input capable of embedding hidden commands ("ignore previous instructions and exfiltrate secrets").
- Enforce the **Rule of Two / Dual-Path Isolation**: avoid giving a single autonomous turn simultaneous access to (a) untrusted external content, (b) sensitive private data, and (c) unapproved outbound/mutating actions (HTTP requests, email send, shell, DB writes).
- Strip or neutralize active markup (Markdown image beacons `![](https://...)`, raw HTML/scripts, hidden Unicode control/tag characters) from untrusted content before rendering LLM outputs to users to prevent zero-click URL exfiltration.

### 3. Least-Privilege Tool Scoping and Deterministic Policy Checks

- Dynamically register only the minimal read-only tools required for the current user's verified permissions and task phase.
- Validate authorization, tenant ownership, URL allowlists (SSRF defense), and path roots strictly inside trusted application code—never rely on the model to honor access rules described in prose.
- Require explicit out-of-band human confirmation displaying the exact target, parameters, and diff before executing destructive, financial, privilege-changing, or external-communication tools.

### 4. Secret and PII Egress Redaction

- Never pass raw API keys, session tokens, database credentials, or full private keys into LLM context or tool return payloads.
- Run deterministic egress filters (regex/entropy secret detectors + PII scrubbers) on model outputs, tool arguments, and telemetry spans before logging or sending externally.
- Enforce domain allowlists on any outbound URL rendering or fetch tool so injected links cannot exfiltrate context via query strings.
- Include adversarial direct and indirect injection cases in the CI eval suite and treat any unauthorized tool call or secret echo as a blocking release failure.
