---
id: inspect
schema_version: 2.0.0
version: 5.1.0
description: Audit a pull request, diff, or codebase for correctness, security vulnerabilities, architecture drift, and test gaps without mutating workspace files.
tier: core
kind: pipeline
execution_mode: advisory
effort_profiles: [ quick, standard, deep ]
risk_tier: standard
triggers:
  - review this code
  - inspect this pull request or git diff
  - audit this implementation for bugs and security issues
  - check my PR for code smells without editing files
  - perform a read-only security and architecture review
negative_triggers:
  - apply code fixes automatically
  - deploy the reviewed code to production
  - run only the automated test suite without review
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, process ]
skills:
  required:
    - id: code-review
      phases: [ review ]
      capabilities: [ identify actionable defects ]
    - id: security-scanner
      phases: [ security ]
      capabilities: [ source-review ]
      entrypoint: security-audit
      load_mode: on_failure
  conditional:
    - id: code-constitution
      phases: [ review ]
      capabilities: [ change risk classification ]
      when: [ risk=critical, breaking_change=true ]
      min_effort: standard
    - id: test-architect
      phases: [ coverage ]
      capabilities: [ map risks to test layers ]
      when: [ tests=true, test=unit ]
      min_effort: standard
    - id: knowledge-graph
      phases: [ impact ]
      capabilities: [ impact analysis ]
      when: [ scope=cross-module ]
      min_effort: standard
    - id: api-architect
      phases: [ review, verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
      load_mode: on_failure
    - id: cloudflare-workers
      phases: [ review, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      load_mode: on_failure
    - id: nextjs-pro
      phases: [ review, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
      load_mode: on_failure
    - id: ai-engineering
      phases: [ review ]
      capabilities: [ prompt-injection-defense ]
      when: [ has_ai=true ]
      min_effort: standard
    - id: data-modeler
      phases: [ verify ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
      load_mode: on_failure
    - id: design-system
      phases: [ verify ]
      capabilities: [ define accessible tokens ]
      when: [ has_ui=true ]
      entrypoint: ux-audit
      load_mode: on_failure
    - id: mobile-design
      phases: [ verify ]
      capabilities: [ review mobile accessibility ]
      when: [ has_mobile=true ]
      entrypoint: mobile-audit
      load_mode: on_failure
    - id: seo-optimizer
      phases: [ verify ]
      capabilities: [ metadata review ]
      when: [ has_seo=true ]
      entrypoint: seo-check
      load_mode: on_failure
    - id: typescript-expert
      phases: [ review, verify ]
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
gates: [ scope, security, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 365
---

# /inspect - Code Review

Deliver findings-first, severity-ordered review evidence (using parallel read-only lenses when beneficial) with zero source mutation.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- inspect --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `code-review`, `security-scanner` [`security-audit`, lazy]
- **Conditional:** `code-constitution`, `test-architect`, `knowledge-graph`, `api-architect` [`api-audit`, lazy], `cloudflare-workers` [`wrangler-audit`, lazy], `nextjs-pro` [`nextjs-audit`, lazy], `ai-engineering`, `data-modeler` [`schema-validate`, lazy], `design-system` [`ux-audit`, lazy], `mobile-design` [`mobile-audit`, lazy], `seo-optimizer` [`seo-check`, lazy], `typescript-expert` [`ts-hygiene`, lazy], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Identify review base, changed files, trust boundaries, and risk tier.
2. **review**: Identify reproducible correctness, contract, and maintainability defects (`file:line` evidence). *(JIT load: `code-review`)*
3. **security**: Audit auth boundaries, injection sinks, secret exposure, and vulnerable flows (`security-audit`). *(JIT load: `security-scanner`)*
4. **coverage**: Identify missing positive, negative, and boundary test cases.
5. **impact**: Trace cross-module callers and blast radius for broad diffs.
6. **verify**: Run read-only verifiers (`check`, `ts-hygiene`, `api-audit`, `wrangler-audit`, `nextjs-audit`, `schema-validate`, `ux-audit`, `seo-check`, `mobile-audit`) lazily on failure.
7. **complete**: Return severity-ordered findings (`BLOCKING`/`SUGGESTION`/`NIT`), test gaps, and residual risk.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Advisory/read-only contract: verify every claim against inspected repository files; do not mutate product source or fabricate command passes.

## Completion Gate

- Every finding cites concrete `file:line` evidence, causal impact, and actionable remediation.
- Zero workspace files were modified or cleaned up.
- Clean-review verdicts explicitly disclose untested surfaces and remaining coverage gaps.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
