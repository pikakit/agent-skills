---
id: cook
schema_version: 2.0.0
version: 5.1.0
description: Implement a small, well-scoped coding change (component toggle, endpoint tweak, helper refactor, or single plan step) using minimal ceremony and targeted verification.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ quick, standard ]
risk_tier: high
triggers:
  - implement this small task
  - make this targeted code change
  - apply this approved plan step
  - add a small UI toggle or helper function
  - refactor one module cleanly
negative_triggers:
  - architect an entire multi-service system
  - perform read-only code review without edits
  - debug an unknown production crash
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: code-craft
      phases: [ implement ]
      capabilities: [ scope implementation changes ]
  conditional:
    - id: smart-router
      phases: [ route ]
      capabilities: [ skill selection ]
      when: [ resolver_mode=declarative_fallback, ambiguous=true ]
    - id: react-pro
      phases: [ implement ]
      capabilities: [ design component boundaries ]
      when: [ framework=react ]
    - id: nextjs-pro
      phases: [ implement, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
    - id: tailwind-kit
      phases: [ implement ]
      capabilities: [ compose maintainable utilities, configure Tailwind v4 ]
      when: [ styling=tailwind ]
    - id: cloudflare-workers
      phases: [ implement, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      min_effort: standard
    - id: nodejs-pro
      phases: [ implement ]
      capabilities: [ service-architecture ]
      when: [ runtime=node, runtime=bun, runtime=deno ]
      min_effort: standard
    - id: python-pro
      phases: [ implement ]
      capabilities: [ service-architecture ]
      when: [ runtime=python ]
      min_effort: standard
    - id: ai-engineering
      phases: [ implement ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
      min_effort: standard
    - id: google-adk-python
      phases: [ implement ]
      capabilities: [ ADK agent selection, typed tool design ]
      when: [ framework=google-adk ]
      min_effort: standard
    - id: api-architect
      phases: [ implement, verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
      min_effort: standard
    - id: data-modeler
      phases: [ implement, verify ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
      min_effort: standard
    - id: security-scanner
      phases: [ verify ]
      capabilities: [ risk-triage ]
      when: [ auth=true, risk=security ]
      entrypoint: security-audit
      min_effort: standard
      load_mode: on_failure
    - id: test-architect
      phases: [ verify ]
      capabilities: [ set test exit gates ]
      when: [ tests=true, test=unit ]
      min_effort: standard
    - id: typescript-expert
      phases: [ implement, verify ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      min_effort: standard
      load_mode: on_failure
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

# /cook - Focused Implementation

Ship a bounded, low-ceremony code change using only the smallest matching domain skill(s) (`--effort quick` for tiny edits) and fast targeted checks, escalating immediately if auth/DB/CI boundaries appear.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- cook --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `code-craft`
- **Conditional:** `smart-router`, `react-pro`, `nextjs-pro` [`nextjs-audit`], `tailwind-kit`, `cloudflare-workers` [`wrangler-audit`], `nodejs-pro`, `python-pro`, `ai-engineering`, `google-adk-python`, `api-architect` [`api-audit`], `data-modeler` [`schema-validate`], `security-scanner` [`security-audit`, lazy], `test-architect`, `typescript-expert` [`ts-hygiene`, lazy], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm exact files, expected behavior, and escalate to `/build` or approval if auth/DB/CI boundaries appear.
2. **route**: Resolve only the smallest matching domain skill(s) via `--auto-context` (and `--effort quick` for narrow edits).
3. **implement**: Apply the minimal coherent edit preserving existing conventions and unrelated work. *(JIT load: `code-craft`)*
4. **verify**: Run targeted typecheck, lint, applicable verifiers, and focused tests covering the changed behavior.
5. **complete**: Report diff scope, exact verification commands, and residual risk.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Requested behavior is verified by direct test or runtime output.
- Diff stays strictly within declared files with zero unrelated refactors.
- Typecheck, lint, and targeted tests pass without silent skips.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
