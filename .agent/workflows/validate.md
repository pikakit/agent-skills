---
id: validate
schema_version: 2.0.0
version: 5.1.0
description: Execute project-configured tests, typechecks, security/secret scans, TS hygiene, Wrangler, Next.js, API contract, schema, UX, SEO, mobile, knowledge, and E2E audits with fail-closed verdicts.
tier: core
kind: pipeline
execution_mode: verification
effort_profiles: [ quick, standard, deep ]
risk_tier: high
triggers:
  - run validation and full test suite
  - execute unit, integration, and E2E tests
  - verify this implementation before release or merge
  - run typecheck, lint, security, and domain checks
  - check whether all quality gates pass
negative_triggers:
  - review pull request prose without executing checks
  - deploy to production immediately
  - write new product features
platforms: [ windows, linux, macos ]
network_policy: allow_declared
timeout_minutes: 60
side_effects: [ read, process ]
skills:
  required:
    - id: test-architect
      phases: [ plan, analyze ]
      capabilities: [ map risks to test layers ]
    - id: knowledge-compiler
      phases: [ execute ]
      capabilities: [ secret prefilter ]
      entrypoint: secret-scan
      load_mode: on_failure
    - id: security-scanner
      phases: [ execute ]
      capabilities: [ dependency-audit ]
      entrypoint: security-audit
      load_mode: on_failure
  conditional:
    - id: e2e-automation
      phases: [ execute ]
      capabilities: [ design resilient browser tests ]
      when: [ test=e2e ]
    - id: agent-browser
      phases: [ execute ]
      capabilities: [ interaction verification ]
      when: [ test=e2e, test=visual ]
    - id: chrome-devtools
      phases: [ analyze ]
      capabilities: [ capture browser evidence ]
      when: [ test=visual ]
    - id: offensive-sec
      phases: [ execute ]
      capabilities: [ engagement-planning ]
      when: [ test=pentest ]
    - id: ai-engineering
      phases: [ plan, execute ]
      capabilities: [ llm-evals ]
      when: [ has_ai=true ]
      min_effort: standard
    - id: data-modeler
      phases: [ execute ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
      load_mode: on_failure
    - id: api-architect
      phases: [ execute ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
      load_mode: on_failure
    - id: cloudflare-deploy
      phases: [ execute ]
      capabilities: [ cloudflare-readiness ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      load_mode: on_failure
    - id: nextjs-pro
      phases: [ execute ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
      load_mode: on_failure
    - id: typescript-expert
      phases: [ execute ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      load_mode: on_failure
    - id: design-system
      phases: [ execute ]
      capabilities: [ define accessible tokens ]
      when: [ has_ui=true ]
      entrypoint: ux-audit
      load_mode: on_failure
    - id: mobile-design
      phases: [ execute ]
      capabilities: [ review mobile accessibility ]
      when: [ has_mobile=true, has_pwa=true ]
      entrypoint: mobile-audit
      load_mode: on_failure
    - id: seo-optimizer
      phases: [ execute ]
      capabilities: [ metadata review ]
      when: [ has_seo=true ]
      entrypoint: seo-check
      load_mode: on_failure
    - id: knowledge-linter
      phases: [ execute ]
      capabilities: [ staleness detection ]
      when: [ has_knowledge=true ]
      entrypoint: lint
      load_mode: on_failure
    - id: problem-checker
      phases: [ execute ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, security, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /validate - Test Validation

Execute all applicable validation commands (`recommended_commands`) directly—loading `on_failure` skill docs only when an auditor fails or warns—while rejecting zero-test green runs.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- validate --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `test-architect`, `knowledge-compiler` [`secret-scan`, lazy], `security-scanner` [`security-audit`, lazy]
- **Conditional:** `e2e-automation`, `agent-browser`, `chrome-devtools`, `offensive-sec`, `ai-engineering`, `data-modeler` [`schema-validate`, lazy], `api-architect` [`api-audit`, lazy], `cloudflare-deploy` [`wrangler-audit`, lazy], `nextjs-pro` [`nextjs-audit`, lazy], `typescript-expert` [`ts-hygiene`, lazy], `design-system` [`ux-audit`, lazy], `mobile-design` [`mobile-audit`, lazy], `seo-optimizer` [`seo-check`, lazy], `knowledge-linter` [`lint`, lazy], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Discover project test/lint/build scripts (`--auto-context`, `--scope`), changed risk, and requested layers.
2. **plan**: Map changed risk to inner-loop vs. outer-loop test layers and multi-valued domain audits. *(JIT load: `test-architect`)*
3. **execute**: Run local test commands and declared entrypoints (`secret-scan`, `security-audit`, plus matched lazy domain verifiers) with bounded timeouts. *(JIT load: `knowledge-compiler`, `security-scanner`)*
4. **analyze**: Classify defects vs. flakes vs. configuration errors; load `on_failure` `SKILL.md` only for failing checks and reject zero-test green runs. *(JIT load: `test-architect`)*
5. **complete**: Return fail-closed verdict (`0`/`1`/`2`), exact commands run, and every `skipped/not_configured` gap.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).
- Verification contract: Execute configured local tests and static auditors read-only with bounded timeouts; fail closed on errors or zero-test passes without downloading packages or mutating source.

## Completion Gate

- Every required configured check executed with non-zero test count (zero-test runs are flagged incomplete).
- Missing optional tools remain explicitly visible as `skipped/not_configured` with zero package downloads.
- Failures, flakes, and configuration errors are separated cleanly in the final report.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
