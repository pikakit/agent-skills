---
id: diagnose
schema_version: 2.0.0
version: 5.1.0
description: Investigate an unexplained failure, 500 error, crash, or flaky test with ranked falsifiable hypotheses and backward root-cause tracing without mutating product code.
tier: domain
kind: pipeline
execution_mode: advisory
effort_profiles: [ quick, standard, deep ]
risk_tier: standard
triggers:
  - diagnose this failure
  - find the root cause
  - explain why this bug occurs
  - investigate why a page throws 500 or crashes
  - trace why a flaky test fails randomly before changing code
negative_triggers:
  - apply a patch directly right now
  - review pull request style without a failure
  - deploy a release to production
platforms: [ windows, linux, macos ]
network_policy: allow_declared
timeout_minutes: 30
side_effects: [ read, process ]
skills:
  required:
    - id: debug-pro
      phases: [ hypothesize, investigate, verify ]
      capabilities: [ form falsifiable hypotheses ]
  conditional:
    - id: debug-pro/root-cause-tracing
      phases: [ investigate ]
      capabilities: [ trace data and control flow ]
      when: [ scope=deep, scope=code, scope=production ]
      min_effort: standard
    - id: observability
      phases: [ investigate ]
      capabilities: [ signal verification ]
      when: [ scope=production ]
      min_effort: standard
    - id: code-review
      phases: [ investigate ]
      capabilities: [ identify actionable defects ]
      when: [ scope=code ]
      min_effort: standard
    - id: chrome-devtools
      phases: [ investigate ]
      capabilities: [ diagnose network and runtime failures ]
      when: [ scope=browser ]
    - id: cloudflare-workers
      phases: [ investigate ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      min_effort: standard
      load_mode: on_failure
    - id: nextjs-pro
      phases: [ investigate ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
      min_effort: standard
      load_mode: on_failure
    - id: ai-engineering
      phases: [ investigate ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
      min_effort: standard
    - id: mcp-management
      phases: [ investigate ]
      capabilities: [ protocol troubleshooting ]
      when: [ has_mcp=true ]
      min_effort: standard
    - id: test-architect
      phases: [ verify ]
      capabilities: [ define deterministic fixtures ]
      when: [ tests=true, test=unit ]
      min_effort: standard
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /diagnose - Root Cause Analysis

Prove the true causal origin through reproducible evidence and disconfirming tests before any remediation edit begins.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- diagnose --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `debug-pro`
- **Conditional:** `debug-pro/root-cause-tracing`, `observability`, `code-review`, `chrome-devtools`, `cloudflare-workers` [`wrangler-audit`, lazy], `nextjs-pro` [`nextjs-audit`, lazy], `ai-engineering`, `mcp-management`, `test-architect`, `problem-checker` [`check`, lazy]

## Phases

1. **reproduce**: Gather verbatim signal, environment, and smallest deterministic repro (or flake trigger rate).
2. **hypothesize**: Rank falsifiable hypotheses and state confirming vs. disconfirming evidence. *(JIT load: `debug-pro`)*
3. **investigate**: Trace backward to the causal producer without mutating repository state. *(JIT load: `debug-pro`)*
4. **verify**: Confirm the proven root cause and specify the Red→Green prevention test. *(JIT load: `debug-pro`)*
5. **complete**: Report facts vs. inference, eliminated rival hypotheses, and Candidate Lessons.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Advisory/read-only contract: verify every claim against inspected repository files; do not mutate product source or fabricate command passes.

## Completion Gate

- Failure is reproduced deterministically or explicitly documented as intermittent with rate/preconditions.
- Root cause has confirming evidence and top rival hypotheses have disconfirming evidence.
- Zero product files were mutated; remediation path and Red→Green verification test are explicit.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
