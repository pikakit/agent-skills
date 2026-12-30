---
id: fix
schema_version: 2.0.0
version: 5.1.0
description: Reproduce, trace, patch, and verify a bug, failing test, compiler error, or crash with a minimal diff and Red→Green regression proof.
tier: core
kind: pipeline
execution_mode: mutation
effort_profiles: [ quick, standard, deep ]
risk_tier: high
triggers:
  - fix this reproduced bug
  - repair this failing test
  - resolve this compiler or TypeScript error
  - patch this crash or broken login
  - debug and fix this regression
negative_triggers:
  - diagnose read-only without changing code
  - trace why failure happens before changing anything
  - redesign an entire system architecture
  - deploy an already verified build
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: debug-pro
      phases: [ confirm, verify ]
      capabilities: [ trace failures to origin ]
    - id: code-craft
      phases: [ patch ]
      capabilities: [ scope implementation changes ]
    - id: test-architect
      phases: [ verify ]
      capabilities: [ set test exit gates ]
    - id: debug-pro/verification-before-completion
      phases: [ verify ]
      capabilities: [ select final evidence ]
  conditional:
    - id: debug-pro/root-cause-tracing
      phases: [ confirm ]
      capabilities: [ trace data and control flow ]
      when: [ scope=deep ]
      min_effort: standard
    - id: debug-pro/defense-in-depth
      phases: [ patch ]
      capabilities: [ map validation boundaries ]
      when: [ defense_in_depth=true, risk=security ]
      min_effort: standard
    - id: security-scanner
      phases: [ verify ]
      capabilities: [ source-review ]
      when: [ auth=true, risk=security ]
      entrypoint: security-audit
      min_effort: standard
      load_mode: on_failure
    - id: cloudflare-workers
      phases: [ confirm, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      min_effort: standard
      load_mode: on_failure
    - id: nextjs-pro
      phases: [ confirm, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
      min_effort: standard
      load_mode: on_failure
    - id: api-architect
      phases: [ verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
      min_effort: standard
      load_mode: on_failure
    - id: ai-engineering
      phases: [ confirm, patch ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
      min_effort: standard
    - id: typescript-expert
      phases: [ patch, verify ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      min_effort: deep
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /fix - Targeted Remediation

Fix the causal producer (not the downstream symptom) within a bounded 3-iteration self-healing budget and prove recovery with a Red→Green regression test.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- fix --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `debug-pro`, `code-craft`, `test-architect`, `debug-pro/verification-before-completion`
- **Conditional:** `debug-pro/root-cause-tracing`, `debug-pro/defense-in-depth`, `security-scanner` [`security-audit`, lazy], `cloudflare-workers` [`wrangler-audit`, lazy], `nextjs-pro` [`nextjs-audit`, lazy], `api-architect` [`api-audit`, lazy], `ai-engineering`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **confirm**: Confirm verbatim reproduction and trace the causal producer before editing. *(JIT load: `debug-pro`)*
2. **patch**: Patch only the causal source with minimal diff and layered guards where invalid state crosses boundaries. *(JIT load: `code-craft`)*
3. **verify**: Prove Red→Green regression test pass plus surrounding typecheck/lint/verifiers/test suite (max 3 bounded iterations). *(JIT load: `debug-pro`, `test-architect`, `debug-pro/verification-before-completion`)*
4. **complete**: Report root cause, diff scope, fresh verification output, Candidate Lessons, and residual risk.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.
- Automatic byte-exact rollback applies to `problem-checker --fix`; for manual edits preserve unrelated user work and leave failed diffs inspectable.

## Completion Gate

- Original failing reproduction now passes under fresh execution output (Red→Green proof).
- Zero new diagnostic fingerprints, weakened assertions, or out-of-scope edits introduced.
- Auth, security, or database-migration fixes escalated for security review and explicit approval.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
